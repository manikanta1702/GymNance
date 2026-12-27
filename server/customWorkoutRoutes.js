// ==============================
// CUSTOM WORKOUTS
// ==============================

module.exports = function registerCustomWorkoutRoutes(
  app,
  pool,
  authenticateToken
) {
  const MAX_EXERCISES = 30;

  function parseWorkoutId(value) {
    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
      return null;
    }

    return id;
  }

  function normalizeExercises(input) {
    if (!Array.isArray(input) || input.length === 0) {
      return { error: "Add at least one exercise" };
    }

    if (input.length > MAX_EXERCISES) {
      return {
        error: `A workout can have at most ${MAX_EXERCISES} exercises`,
      };
    }

    const seen = new Set();
    const exercises = [];

    for (const item of input) {
      const exerciseId = Number(item?.exerciseId);
      const sets = Number(item?.sets);
      const reps = Number(item?.reps);
      const weight =
        item?.weight === "" ||
        item?.weight === undefined ||
        item?.weight === null
          ? 0
          : Number(item.weight);

      if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
        return { error: "Each exercise needs a valid exercise id" };
      }

      if (seen.has(exerciseId)) {
        return { error: "An exercise is added more than once" };
      }

      if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
        return { error: "Sets must be a whole number between 1 and 20" };
      }

      if (!Number.isInteger(reps) || reps < 1 || reps > 100) {
        return { error: "Reps must be a whole number between 1 and 100" };
      }

      if (!Number.isFinite(weight) || weight < 0 || weight > 2000) {
        return { error: "Weight must be between 0 and 2000" };
      }

      seen.add(exerciseId);
      exercises.push({ exerciseId, sets, reps, weight });
    }

    return { exercises };
  }

  function mapWorkout(row, exerciseRows) {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      exercises: exerciseRows.map((entry) => ({
        id: entry.id,
        exerciseId: entry.exercise_id,
        position: entry.position,
        sets: Number(entry.sets),
        reps: Number(entry.reps),
        weight: Number(entry.weight),
      })),
    };
  }

  async function fetchExercises(queryable, workoutId) {
    const result = await queryable.query(
      `SELECT id, workout_id, exercise_id, position, sets, reps, weight
       FROM custom_workout_exercises
       WHERE workout_id = $1
       ORDER BY position ASC, id ASC`,
      [workoutId]
    );

    return result.rows;
  }

  async function fetchWorkout(queryable, workoutId, userId) {
    const workoutResult = await queryable.query(
      `SELECT id, name, description, created_at, updated_at
       FROM custom_workouts
       WHERE id = $1 AND user_id = $2`,
      [workoutId, userId]
    );

    if (workoutResult.rows.length === 0) {
      return null;
    }

    const exerciseRows = await fetchExercises(queryable, workoutId);

    return mapWorkout(workoutResult.rows[0], exerciseRows);
  }

  async function insertExercises(client, workoutId, exercises) {
    for (let index = 0; index < exercises.length; index += 1) {
      const item = exercises[index];

      await client.query(
        `INSERT INTO custom_workout_exercises
         (workout_id, exercise_id, position, sets, reps, weight)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          workoutId,
          item.exerciseId,
          index,
          item.sets,
          item.reps,
          item.weight,
        ]
      );
    }
  }

  // ==============================
  // LIST CUSTOM WORKOUTS
  // ==============================

  app.get("/api/workouts/custom", authenticateToken, async (req, res) => {
    try {
      const workoutsResult = await pool.query(
        `SELECT id, name, description, created_at, updated_at
         FROM custom_workouts
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC`,
        [req.user.id]
      );

      const exercisesResult = await pool.query(
        `SELECT e.id, e.workout_id, e.exercise_id, e.position, e.sets, e.reps, e.weight
         FROM custom_workout_exercises e
         INNER JOIN custom_workouts w ON w.id = e.workout_id
         WHERE w.user_id = $1
         ORDER BY e.workout_id ASC, e.position ASC, e.id ASC`,
        [req.user.id]
      );

      const exercisesByWorkout = new Map();

      exercisesResult.rows.forEach((row) => {
        if (!exercisesByWorkout.has(row.workout_id)) {
          exercisesByWorkout.set(row.workout_id, []);
        }

        exercisesByWorkout.get(row.workout_id).push(row);
      });

      const workouts = workoutsResult.rows.map((row) =>
        mapWorkout(row, exercisesByWorkout.get(row.id) || [])
      );

      res.json({ workouts });
    } catch (error) {
      console.error("Custom workouts fetch error:", error);

      res.status(500).json({
        message: "Failed to load custom workouts",
      });
    }
  });

  // ==============================
  // GET ONE CUSTOM WORKOUT
  // ==============================

  app.get("/api/workouts/custom/:id", authenticateToken, async (req, res) => {
    try {
      const workoutId = parseWorkoutId(req.params.id);

      if (!workoutId) {
        return res.status(400).json({ message: "Invalid workout id" });
      }

      const workout = await fetchWorkout(pool, workoutId, req.user.id);

      if (!workout) {
        return res.status(404).json({ message: "Custom workout not found" });
      }

      res.json({ workout });
    } catch (error) {
      console.error("Custom workout fetch error:", error);

      res.status(500).json({
        message: "Failed to load custom workout",
      });
    }
  });

  // ==============================
  // CREATE CUSTOM WORKOUT
  // ==============================

  app.post("/api/workouts/custom", authenticateToken, async (req, res) => {
    const client = await pool.connect();

    try {
      const name = String(req.body?.name || "").trim();
      const description = String(req.body?.description || "").trim();

      if (!name) {
        return res.status(400).json({ message: "Workout name is required" });
      }

      if (name.length > 80) {
        return res.status(400).json({
          message: "Workout name must be 80 characters or less",
        });
      }

      if (description.length > 300) {
        return res.status(400).json({
          message: "Description must be 300 characters or less",
        });
      }

      const { exercises, error } = normalizeExercises(req.body?.exercises);

      if (error) {
        return res.status(400).json({ message: error });
      }

      await client.query("BEGIN");

      const workoutResult = await client.query(
        `INSERT INTO custom_workouts (user_id, name, description)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [req.user.id, name, description]
      );

      const workoutId = workoutResult.rows[0].id;

      await insertExercises(client, workoutId, exercises);

      await client.query("COMMIT");

      const workout = await fetchWorkout(client, workoutId, req.user.id);

      res.status(201).json({
        message: "Custom workout saved successfully",
        workout,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("Custom workout save error:", error);

      res.status(500).json({
        message: "Failed to save custom workout",
      });
    } finally {
      client.release();
    }
  });

  // ==============================
  // UPDATE CUSTOM WORKOUT
  // ==============================

  app.put("/api/workouts/custom/:id", authenticateToken, async (req, res) => {
    const client = await pool.connect();

    try {
      const workoutId = parseWorkoutId(req.params.id);

      if (!workoutId) {
        return res.status(400).json({ message: "Invalid workout id" });
      }

      const name = String(req.body?.name || "").trim();
      const description = String(req.body?.description || "").trim();

      if (!name) {
        return res.status(400).json({ message: "Workout name is required" });
      }

      if (name.length > 80) {
        return res.status(400).json({
          message: "Workout name must be 80 characters or less",
        });
      }

      if (description.length > 300) {
        return res.status(400).json({
          message: "Description must be 300 characters or less",
        });
      }

      const { exercises, error } = normalizeExercises(req.body?.exercises);

      if (error) {
        return res.status(400).json({ message: error });
      }

      await client.query("BEGIN");

      const updateResult = await client.query(
        `UPDATE custom_workouts
         SET name = $1, description = $2, updated_at = CURRENT_TIMESTAMP
         WHERE id = $3 AND user_id = $4
         RETURNING id`,
        [name, description, workoutId, req.user.id]
      );

      if (updateResult.rows.length === 0) {
        await client.query("ROLLBACK");

        return res.status(404).json({ message: "Custom workout not found" });
      }

      await client.query(
        "DELETE FROM custom_workout_exercises WHERE workout_id = $1",
        [workoutId]
      );

      await insertExercises(client, workoutId, exercises);

      await client.query("COMMIT");

      const workout = await fetchWorkout(client, workoutId, req.user.id);

      res.json({
        message: "Custom workout updated successfully",
        workout,
      });
    } catch (error) {
      await client.query("ROLLBACK");

      console.error("Custom workout update error:", error);

      res.status(500).json({
        message: "Failed to update custom workout",
      });
    } finally {
      client.release();
    }
  });

  // ==============================
  // DELETE CUSTOM WORKOUT
  // ==============================

  app.delete("/api/workouts/custom/:id", authenticateToken, async (req, res) => {
    try {
      const workoutId = parseWorkoutId(req.params.id);

      if (!workoutId) {
        return res.status(400).json({ message: "Invalid workout id" });
      }

      const result = await pool.query(
        `DELETE FROM custom_workouts
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [workoutId, req.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Custom workout not found" });
      }

      res.json({ message: "Custom workout deleted successfully" });
    } catch (error) {
      console.error("Custom workout delete error:", error);

      res.status(500).json({
        message: "Failed to delete custom workout",
      });
    }
  });
};
