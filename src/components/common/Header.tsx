import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@apollo/client";
import { Bell, BookOpen, CircleUserRound, ClipboardList, Code2, History, LogIn, Menu, Moon, Plus, Settings, Sun, X } from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { SEARCH_QUERY, SEARCH_KINDS, kindDescription, kindHref, kindTitle, totalResults, type Searchable } from "../../api/search";

const primaryLinks = [
  ["/tasks", "Задачи", Code2],
  ["/materials", "Материалы", BookOpen],
  ["/practice", "Практика", ClipboardList],
] as const;

const catalogLinks = [
  ["/universities", "Университеты"],
  ["/programs", "Программы"],
  ["/courses", "Курсы"],
  ["/topics", "Темы"],
] as const;

type SearchGroup = { kind: (typeof SEARCH_KINDS)[number]; items: Searchable[] };

// Header формирует каркас приложения: спокойный сайдбар с навигацией и тонкий
// топбар с глобальным поиском и действиями. На страницах входа/регистрации
// остаётся только топбар.
export function Header() {
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin, logout } = useAuth();
  const { preference, resolvedTheme, cycleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const mobileClose = useRef<HTMLButtonElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const location = useLocation();
  const isAuthPage = ["/login", "/register", "/account/recovery"].includes(location.pathname);

  // Закрываем все меню и сбрасываем поиск при смене маршрута: попапы не должны
  // переживать навигацию (клик по ссылке меню, back/forward, Enter в поиске,
  // logout и повторный вход в другой аккаунт).
  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
    setQuery("");
    setDebouncedQuery("");
  }, [location.pathname, location.search]);

  // Дебаунс запроса подсказок, чтобы не дёргать бэкенд на каждый символ.
  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(handle);
  }, [query]);

  const { data, loading, error } = useQuery(SEARCH_QUERY, {
    variables: { query: debouncedQuery, limit: 5 },
    skip: !debouncedQuery,
    fetchPolicy: "no-cache",
  });
  const normalizedQuery = query.trim();
  const currentResultsReady = normalizedQuery === debouncedQuery && !loading;

  const groups = useMemo(() => {
    if (!currentResultsReady) return [] as SearchGroup[];
    const results = data?.search;
    if (!results || totalResults(results) === 0) return [] as SearchGroup[];
    const out: SearchGroup[] = [];
    for (const kind of SEARCH_KINDS) {
      const items = results[kind.key] as unknown as Searchable[];
      if (items.length) out.push({ kind, items });
    }
    return out;
  }, [currentResultsReady, data]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  useEffect(() => {
    if (mobileOpen) mobileClose.current?.focus();
  }, [mobileOpen]);

  const closeMobile = () => {
    if (!mobileOpen) return;
    setMobileOpen(false);
    mobileToggle.current?.focus();
  };

  return <>
    {!isAuthPage && (
      <aside
        className={`app-sidebar${mobileOpen ? " is-open" : ""}`}
        id="app-sidebar"
        onKeyDown={(event) => {
          if (!mobileOpen) return;
          if (event.key === "Escape") closeMobile();
          if (event.key !== "Tab") return;
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a[href], button, summary"))
            .filter((element) => element.getClientRects().length > 0);
          const first = controls[0];
          const last = controls.at(-1);
          if (event.shiftKey && event.target === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <div className="sidebar-heading">
          <Link className="brand" to="/" aria-label="Overmindv — главная" onClick={closeMobile}>
            <span className="brand__mark" aria-hidden="true">О</span>
            <strong>Overmindv</strong>
          </Link>
          {mobileOpen && <button className="header-icon mobile-menu-button" ref={mobileClose} onClick={closeMobile} aria-label="Закрыть меню" type="button"><X size={19} /></button>}
        </div>

        <nav className="sidebar-nav" aria-label="Основная навигация">
          {primaryLinks.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} onClick={closeMobile}><Icon size={17} aria-hidden="true" />{label}</NavLink>
          ))}
          {isAuthenticated && <NavLink to="/history" onClick={closeMobile}><History size={17} aria-hidden="true" />История решений</NavLink>}
        </nav>

        <details className="sidebar-section" key={`catalog-${location.pathname}`} open={catalogLinks.some(([path]) => location.pathname.startsWith(path)) || undefined}>
          <summary>Каталог</summary>
          <nav className="sidebar-nav" aria-label="Каталог">
          {catalogLinks.map(([to, label]) => <NavLink key={to} to={to} onClick={closeMobile}>{label}</NavLink>)}
          </nav>
        </details>

        {isAdmin && (
          <>
            <details className="sidebar-section" key={`admin-${location.pathname}`} open={location.pathname.startsWith("/admin") || undefined}>
              <summary>Администрирование</summary>
              <nav className="sidebar-nav" aria-label="Администрирование">
                <Link className={location.pathname.startsWith("/admin/catalog/") ? "active" : undefined} to="/admin/catalog/universities" onClick={closeMobile}>Каталог</Link>
                <NavLink to="/admin/collected-tasks" onClick={closeMobile}>Сбор и проверка</NavLink>
                <NavLink to="/admin/users" onClick={closeMobile}>Пользователи</NavLink>
                <NavLink className="sidebar-notifications" to="/notifications" onClick={closeMobile}>Уведомления</NavLink>
              </nav>
            </details>
            <div className="sidebar__footer">
              <Link className="button button--ghost button--full" to="/admin/tasks/new" onClick={closeMobile}><Plus size={16} aria-hidden="true" />Создать задачу</Link>
            </div>
          </>
        )}
      </aside>
    )}

    {mobileOpen && !isAuthPage && <button className="sidebar-backdrop" aria-hidden="true" tabIndex={-1} onClick={closeMobile} type="button" />}

    <header className="app-topbar">
      {!isAuthPage && (
        <button className="header-icon mobile-menu-button" ref={mobileToggle} onClick={() => setMobileOpen(true)} aria-controls="app-sidebar" aria-expanded={mobileOpen} aria-label="Открыть меню" type="button">
          <Menu size={19} />
        </button>
      )}

      {isAuthPage && <Link className="brand" to="/" aria-label="Overmindv — главная"><span className="brand__mark">О</span><span className="brand__text"><strong>Overmindv</strong></span></Link>}

      <form className="global-search" onSubmit={submitSearch} role="search">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input aria-label="Глобальный поиск" onChange={(event) => setQuery(event.target.value)} placeholder="Поиск" value={query} />
        {query.trim() && (
          <div className="global-search__suggestions" aria-label="Варианты поиска">
            {!currentResultsReady
              ? <p className="global-search__state">Ищем…</p>
              : error
                ? <p className="global-search__state">Не удалось выполнить поиск. Попробуйте ещё раз.</p>
              : groups.length === 0
                ? <p className="global-search__state">Нет совпадений по запросу «{query.trim()}»</p>
                : groups.map(({ kind, items }) => (
                    <div className="global-search__group" key={kind.key}>
                      <span className="global-search__group-label">{kind.label}</span>
                      {items.map((item) => (
                        <Link key={item.id} to={`${kindHref(kind.key)}/${item.id}`} onClick={() => setQuery("")}>
                          <strong>{kindTitle(item)}</strong>
                          <small>{kind.singular} · {kindDescription(item)}</small>
                        </Link>
                      ))}
                    </div>
                  ))}
          </div>
        )}
      </form>

      <div className="header-actions">
        {isAdmin && <button className="header-icon header-admin-control" onClick={() => navigate("/notifications")} aria-label="Уведомления" title="Уведомления" type="button"><Bell size={17} /></button>}
        <button className="header-icon" onClick={cycleTheme} title={`Тема: ${preference}`} type="button" aria-label="Переключить тему">
          {resolvedTheme === "dark" ? <Moon size={17} /> : <Sun size={17} />}
        </button>
        {isAuthenticated ? (
          <div className="header-menu">
            <button className="header-icon" onClick={() => setProfileOpen((value) => !value)} aria-label="Меню профиля" aria-expanded={profileOpen} type="button">
              <CircleUserRound size={19} />
            </button>
            {profileOpen && (
              <div className="popover-menu popover-menu--right">
                <Link onClick={() => setProfileOpen(false)} to="/profile"><CircleUserRound size={15} /> Профиль</Link>
                <Link onClick={() => setProfileOpen(false)} to="/leaderboard">Рейтинг</Link>
                <Link onClick={() => setProfileOpen(false)} to="/profile/settings"><Settings size={15} /> Настройки</Link>
                <button onClick={logout} type="button"><LogIn size={15} /> Выйти</button>
              </div>
            )}
          </div>
        ) : (
          <Link className="header-action" to="/login"><LogIn size={16} /> <span className="action-label">Войти</span></Link>
        )}
      </div>
    </header>
  </>;
}
