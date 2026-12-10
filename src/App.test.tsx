import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, useLocation } from "react-router-dom";
import { expect, test, vi } from "vitest";
import App from "./App";

vi.mock("./components/common/Header", () => ({
  Header: () => <nav><Link to="/error?view=ok">Навигация</Link></nav>,
}));
vi.mock("./components/CollectionNotifications", () => ({
  CollectionNotifications: () => <button>Уведомление</button>,
}));
vi.mock("./routes", () => ({
  AppRoutes: function TestRoutes() {
    const { pathname, search } = useLocation();
    if (pathname === "/error" && !search) throw new Error("fixture-private-page-error");
    return <main><h1>Готовая страница</h1><button>Действие страницы</button></main>;
  },
}));

test("первой клавишей Tab можно перейти к содержанию", async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><App /></MemoryRouter>);

  await user.tab();
  expect(screen.getByRole("link", { name: "Перейти к содержанию" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(document.getElementById("page-content")).toHaveFocus();
  await user.tab();
  expect(screen.getByRole("button", { name: "Действие страницы" })).toHaveFocus();
});

test("при сбое маршрут показывает нейтральную ошибку, а навигация открывает другую страницу", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/error"]}><App /></MemoryRouter>);

    expect(screen.getByRole("heading", { name: "Не удалось открыть страницу" })).toHaveFocus();
    expect(screen.queryByText("fixture-private-page-error")).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Навигация" }));
    expect(screen.getByRole("heading", { name: "Готовая страница" })).toBeVisible();
  } finally {
    spy.mockRestore();
  }
});
