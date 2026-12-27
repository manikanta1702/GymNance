import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import Exercises from "./pages/Exercises";
import Workouts from "./pages/Workouts";
import Nutrition from "./pages/Nutrition";
import About from "./pages/About";
import ExerciseDetails from "./pages/ExerciseDetails";
import WorkoutDetails from "./pages/WorkoutDetails";
import WorkoutSession from "./pages/WorkoutSession";
import WorkoutSummary from "./pages/WorkoutSummary";
import WorkoutHistory from "./pages/WorkoutHistory";
import Progress from "./pages/Progress";
import AICoach from "./pages/AI_Coach";
import Settings from "./pages/Settings";
import CustomWorkouts from "./pages/CustomWorkouts";
import WorkoutBuilder from "./pages/WorkoutBuilder";

import AppLayout from "./components/layout/AppLayout";

// The camera and pose model are large. Load them only when this page opens.
const FormCheck = lazy(() => import("./pages/FormCheck"));

function PageLoader() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center bg-[#070609] px-5 text-sm text-[#8F8998]">
      Loading AI Form Check...
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Pages */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/about" element={<About />} />

        {/* GymNance App */}
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="history" element={<WorkoutHistory />} />
          <Route path="dashboard" element={<Dashboard />} />  
          <Route path="exercises" element={<Exercises />} />
          <Route
            path="exercises/:id/form-check"
            element={
              <Suspense fallback={<PageLoader />}>
                <FormCheck />
              </Suspense>
            }
          />
          <Route path="exercises/:id" element={<ExerciseDetails />} />  
          <Route path="workouts" element={<Workouts />} />
          <Route path="workouts/custom" element={<CustomWorkouts />} />
          <Route path="workouts/custom/new" element={<WorkoutBuilder />} />
          <Route path="workouts/custom/:id/edit" element={<WorkoutBuilder />} />
          <Route
            path="workouts/custom/:id/session"
            element={<WorkoutSession custom />}
          />
          <Route path="workouts/custom/:id/summary" element={<WorkoutSummary />} />
          <Route path="workouts/:id" element={<WorkoutDetails />} />
          <Route path="workouts/:id/session" element={<WorkoutSession />} />
          <Route path="workouts/:id/summary" element={<WorkoutSummary />} />
          <Route path="nutrition" element={<Nutrition />} />
          <Route path="progress" element={<Progress />} />
          <Route path="ai-coach" element={<AICoach />} />
          <Route path="settings" element={<Settings />} />  
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;