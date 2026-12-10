import { MockedProvider } from "@apollo/client/testing";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  RATING_LEADERBOARD_QUERY, OWN_RATING_QUERY, RATING_VISIBILITY_QUERY, OWN_SCORE_HISTORY_QUERY, SET_RATING_VISIBILITY_MUTATION,
} from "../../api/rating";
import { RatingPage } from "./RatingPage";

it("показывает одинаковые баллы и отрицательную корректировку, затем скрывает участника", async () => {
  const page = { request: { query: RATING_LEADERBOARD_QUERY, variables: { mode: "TOTAL", cursor: null } } };
  const entry = { userId: "owner", displayName: "Автор", points: 10 };
  const peer = { userId: "peer", displayName: "Студент", points: 10 };
  const mocks = [
    { ...page, maxUsageCount: 2, result: { data: { leaderboard: { entries: [entry, peer], nextCursor: "next" } } } },
    { request: { query: RATING_LEADERBOARD_QUERY, variables: { mode: "TOTAL", cursor: "next" } },
      result: { data: { leaderboard: { entries: [{ userId: "third", displayName: "Рецензент", points: 2 }], nextCursor: null } } } },
    { request: { query: OWN_RATING_QUERY }, result: { data: { myRating: { total: 10, learning: 5, contribution: 5 } } } },
    { request: { query: RATING_VISIBILITY_QUERY }, result: { data: { myRatingVisibility: true } } },
    { request: { query: OWN_SCORE_HISTORY_QUERY, variables: { cursor: null } }, result: { data: { scoreHistory: {
      entries: [{ id: "change", track: "CONTRIBUTION", reason: "reversal", points: -5, occurredAt: "2026-12-10T00:00:00Z" }],
      nextCursor: null,
    } } } },
    { request: { query: SET_RATING_VISIBILITY_MUTATION, variables: { visible: false } }, result: { data: { setMyRatingVisibility: false } } },
    { ...page, result: { data: { leaderboard: { entries: [peer], nextCursor: null } } } },
  ];
  render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter><RatingPage /></MemoryRouter></MockedProvider>);
  const board = await screen.findByRole("table", { name: "Участники" });
  expect(within(board).getAllByText("10")).toHaveLength(2);
  expect(await screen.findByText("Отмена начисления")).toBeVisible();
  expect(screen.getByText("−5")).toBeVisible();
  const pagination = screen.getByRole("navigation", { name: "Страницы рейтинга" });
  fireEvent.click(within(pagination).getByRole("button", { name: "Далее" }));
  expect(await screen.findByRole("link", { name: "Рецензент" })).toBeVisible();
  fireEvent.click(within(screen.getByRole("navigation", { name: "Страницы рейтинга" })).getByRole("button", { name: "Назад" }));
  expect(await screen.findByRole("link", { name: "Автор" })).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Скрыть профиль из рейтинга" }));
  expect(await screen.findByText("Ваш профиль скрыт из рейтинга.")).toBeVisible();
  expect(await screen.findByRole("link", { name: "Студент" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Автор" })).toBeNull();
});
