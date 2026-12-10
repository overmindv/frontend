import { AccountRecoveryPage } from "./pages/AccountRecoveryPage";
import { AccountPrivacyPage } from "./pages/AccountPrivacyPage";
import { SavedPlansPage } from "./pages/SavedPlansPage";
import { SavedPlanPage } from "./pages/SavedPlanPage";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PrivateRoute } from "./components/PrivateRoute";
import { PublicOnlyRoute } from "./components/PublicOnlyRoute";
import { LoginPage } from "./pages/LoginPage";
import { ProfilePage, ProfileSettingsPage, PublicUserProfilePage } from "./pages/ProfilePage";
import { RegisterPage } from "./pages/RegisterPage";
import { CourseFormPage, CoursesPage, ProgramFormPage, ProgramsPage, TopicFormPage, TopicsPage, UniversitiesPage, UniversityFormPage } from "./pages/admin/CatalogPages";
import { AdminTaskFormPage, AdminTasksPage } from "./pages/admin/TasksAdminPages";
import { AdminUsersPage } from "./pages/admin/UsersPage";
import { CandidateEditorPage, CollectedTasksPage } from "./pages/admin/CollectedTasksPage";
import { CodeSubmissionDetailPage, SubmissionDetailPage, SubmissionHistoryPage, TaskSolvePage, TasksPage } from "./pages/tasks/TasksPages";
import { ProblemListPage, ProblemListsPage } from "./pages/tasks/ProblemListsPage";
import { HomePage } from "./pages/HomePage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { CatalogBrowsePage, CatalogDetailPage } from "./pages/CatalogBrowsePage";
import { PracticePage } from "./pages/PracticePage";
import { SearchPage } from "./pages/SearchPage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { ComparePage } from "./pages/ComparePage";
import { Spinner } from "./components/common/Spinner";

const RatingPage = lazy(() => import("./pages/rating/RatingPage").then(({ RatingPage }) => ({ default: RatingPage })));
const LearnerStudyPlanPage = lazy(() => import("./pages/learning/LearnerStudyPlanPage").then(({ LearnerStudyPlanPage }) => ({ default: LearnerStudyPlanPage })));
const LearnerDiagnosticPage = lazy(() => import("./pages/learning/LearnerDiagnosticPage").then(({ LearnerDiagnosticPage }) => ({ default: LearnerDiagnosticPage })));
const LearnerGoalPage = lazy(() => import("./pages/learning/LearnerGoalPage").then(({ LearnerGoalPage }) => ({ default: LearnerGoalPage })));
const MaterialCatalogPage = lazy(() => import("./pages/materials/MaterialCatalogPage"));
const MaterialReadPage = lazy(() => import("./pages/materials/MaterialReadPage"));
const MaterialDraftPage = lazy(() => import("./pages/materials/editor/MaterialDraftPage"));
const MaterialChangePage = lazy(() => import("./pages/materials/changes/MaterialChangePage"));
const MaterialChangeFormPage = lazy(() => import("./pages/materials/changes/MaterialChangeFormPage"));

export function AppRoutes() {
  return (
    <Routes>
<Route path="/plans" element={<PrivateRoute><SavedPlansPage /></PrivateRoute>} />
<Route path="/plans/:id" element={<SavedPlanPage />} />
      <Route path="/" element={<HomePage />} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/universities" element={<CatalogBrowsePage kind="universities" />} />
      <Route path="/universities/:id" element={<CatalogDetailPage kind="universities" />} />
      <Route path="/programs" element={<CatalogBrowsePage kind="programs" />} />
      <Route path="/programs/:id" element={<CatalogDetailPage kind="programs" />} />
      <Route path="/courses" element={<CatalogBrowsePage kind="courses" />} />
      <Route path="/courses/:id" element={<CatalogDetailPage kind="courses" />} />
      <Route path="/topics" element={<CatalogBrowsePage kind="topics" />} />
      <Route path="/topics/:id" element={<CatalogDetailPage kind="topics" />} />
      <Route path="/materials" element={<PrivateRoute><Suspense fallback={<Spinner label="Загружаем материалы" />}><MaterialCatalogPage /></Suspense></PrivateRoute>} />
      <Route path="/materials/new" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем редактор" />}><MaterialDraftPage /></Suspense></PrivateRoute>} />
      <Route path="/materials/:id/changes/new" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем редактор" />}><MaterialChangeFormPage /></Suspense></PrivateRoute>} />
      <Route path="/materials/changes/:changeId/edit" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем редактор" />}><MaterialChangeFormPage /></Suspense></PrivateRoute>} />
      <Route path="/materials/changes/:changeId/rebase" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем редактор" />}><MaterialChangeFormPage rebase /></Suspense></PrivateRoute>} />
      <Route path="/materials/changes/:changeId" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем предложение" />}><MaterialChangePage /></Suspense></PrivateRoute>} />
      <Route path="/materials/:id/edit" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем редактор" />}><MaterialDraftPage /></Suspense></PrivateRoute>} />
      <Route path="/materials/:id" element={<PrivateRoute><Suspense fallback={<Spinner label="Открываем материал" />}><MaterialReadPage /></Suspense></PrivateRoute>} />
      <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
      <Route path="/register" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
      <Route path="/tasks" element={<TasksPage />} />
      <Route path="/tasks/collections" element={<PrivateRoute><ProblemListsPage /></PrivateRoute>} />
      <Route path="/tasks/collections/:id" element={<PrivateRoute><ProblemListPage /></PrivateRoute>} />
      <Route path="/tasks/:id" element={<TaskSolvePage />} />
      <Route path="/learning/goal/:goalId/plan" element={<PrivateRoute><Suspense fallback={<Spinner />}><LearnerStudyPlanPage /></Suspense></PrivateRoute>} />
      <Route path="/learning/goal/:goalId/diagnostic" element={<PrivateRoute><Suspense fallback={<Spinner />}><LearnerDiagnosticPage /></Suspense></PrivateRoute>} />
      <Route path="/learning/goal" element={<PrivateRoute><Suspense fallback={<Spinner />}><LearnerGoalPage /></Suspense></PrivateRoute>} />
      <Route path="/practice" element={<PrivateRoute><PracticePage /></PrivateRoute>} />
      <Route path="/history" element={<PrivateRoute><SubmissionHistoryPage /></PrivateRoute>} />
      <Route path="/history/:id" element={<PrivateRoute><SubmissionDetailPage /></PrivateRoute>} />
      <Route path="/code-submission/:id" element={<PrivateRoute><CodeSubmissionDetailPage /></PrivateRoute>} />
      <Route path="/notifications" element={<PrivateRoute><NotificationsPage /></PrivateRoute>} />
      <Route path="/profile" element={<PrivateRoute><ProfilePage /></PrivateRoute>} />
      <Route path="/account/recovery" element={<AccountRecoveryPage />} />
      <Route path="/account/privacy" element={<AccountPrivacyPage />} />
      <Route path="/profile/settings" element={<PrivateRoute><ProfileSettingsPage /></PrivateRoute>} />
      <Route path="/users/:id" element={<PrivateRoute><PublicUserProfilePage /></PrivateRoute>} />
      <Route path="/rating" element={<PrivateRoute><Suspense fallback={<Spinner />}><RatingPage /></Suspense></PrivateRoute>} />
      <Route path="/leaderboard" element={<PrivateRoute><LeaderboardPage /></PrivateRoute>} />
      <Route path="/compare/:id" element={<PrivateRoute><ComparePage /></PrivateRoute>} />
      <Route path="/admin/tasks" element={<PrivateRoute><AdminTasksPage /></PrivateRoute>} />
      <Route path="/admin/tasks/new" element={<PrivateRoute><AdminTaskFormPage create /></PrivateRoute>} />
      <Route path="/admin/tasks/:id" element={<PrivateRoute><AdminTaskFormPage /></PrivateRoute>} />
      <Route path="/admin/users" element={<PrivateRoute><AdminUsersPage /></PrivateRoute>} />
      <Route path="/admin/collected-tasks" element={<PrivateRoute><CollectedTasksPage /></PrivateRoute>} />
      <Route path="/admin/collected-tasks/:id" element={<PrivateRoute><CandidateEditorPage /></PrivateRoute>} />
      <Route path="/admin/catalog/universities" element={<PrivateRoute><UniversitiesPage /></PrivateRoute>} />
      <Route path="/admin/catalog/universities/new" element={<PrivateRoute><UniversityFormPage create /></PrivateRoute>} />
      <Route path="/admin/catalog/universities/:id" element={<PrivateRoute><UniversityFormPage /></PrivateRoute>} />
      <Route path="/admin/catalog/universities/:id/programs" element={<PrivateRoute><ProgramsPage /></PrivateRoute>} />
      <Route path="/admin/catalog/programs" element={<PrivateRoute><ProgramsPage /></PrivateRoute>} />
      <Route path="/admin/catalog/programs/new" element={<PrivateRoute><ProgramFormPage create /></PrivateRoute>} />
      <Route path="/admin/catalog/programs/:id" element={<PrivateRoute><ProgramFormPage /></PrivateRoute>} />
      <Route path="/admin/catalog/programs/:id/courses" element={<PrivateRoute><CoursesPage /></PrivateRoute>} />
      <Route path="/admin/catalog/courses" element={<PrivateRoute><CoursesPage /></PrivateRoute>} />
      <Route path="/admin/catalog/courses/new" element={<PrivateRoute><CourseFormPage create /></PrivateRoute>} />
      <Route path="/admin/catalog/courses/:id" element={<PrivateRoute><CourseFormPage /></PrivateRoute>} />
      <Route path="/admin/catalog/courses/:id/topics" element={<PrivateRoute><TopicsPage /></PrivateRoute>} />
      <Route path="/admin/catalog/topics" element={<PrivateRoute><TopicsPage /></PrivateRoute>} />
      <Route path="/admin/catalog/topics/new" element={<PrivateRoute><TopicFormPage create /></PrivateRoute>} />
      <Route path="/admin/catalog/topics/:id" element={<PrivateRoute><TopicFormPage /></PrivateRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
