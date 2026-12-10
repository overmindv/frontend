import { useRef } from "react";
import { useLocation } from "react-router-dom";
import { Header } from "./components/common/Header";
import { RouteErrorBoundary } from "./components/common/RouteErrorBoundary";
import { AppRoutes } from "./routes";
import { CollectionNotifications } from "./components/CollectionNotifications";

export default function App() {
  const location = useLocation();
  const content = useRef<HTMLDivElement>(null);
  // На страницах входа/регистрации сайдбар и глобальный поиск не нужны.
  const isAuthPage = ["/login", "/register", "/account/recovery"].includes(location.pathname);

  return (
    <div className={isAuthPage ? "app-frame is-auth" : "app-frame"}>
      <a className="skip-link" href="#page-content" onClick={(event) => {
        if (!content.current) return;
        event.preventDefault();
        content.current.focus();
      }}>Перейти к содержанию</a>
      <Header />
      <div className="app-frame__main">
        <CollectionNotifications />
        <div id="page-content" ref={content} tabIndex={-1}>
          <RouteErrorBoundary navigationKey={location.key}>
            <AppRoutes />
          </RouteErrorBoundary>
        </div>
      </div>
    </div>
  );
}
