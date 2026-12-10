import { MockedProvider } from "@apollo/client/testing";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { COURSES_QUERY, CREATE_TOPIC, PROGRAM_QUERY, PROGRAMS_QUERY, TOPIC_QUERY, TOPICS_QUERY, UNIVERSITIES_QUERY, type Topic } from "../../api/catalog";
import { AuthProvider } from "../../context/AuthContext";
import { meMock } from "../../test/authMocks";
import { ProgramFormPage, TopicFormPage, TopicsPage } from "./CatalogPages";

test.each([
  ["/admin/catalog/topics", null],
  ["/admin/catalog/courses/algorithms/topics", "algorithms"],
])("быстро создает тему и обновляет список: %s", async (path, courseId) => {
  const user = userEvent.setup();
  const topic = {
    __typename: "Topic",
    id: "binary-search",
    courseId,
    parentTopicId: null,
    title: "Бинарный поиск",
    slug: "binary-search",
    description: "",
    orderIndex: 0,
    difficulty: "basic",
    status: "draft",
    createdAt: "",
    updatedAt: "",
  } satisfies Topic & { __typename: "Topic" };
  const listRequest = { query: TOPICS_QUERY, variables: { parentId: courseId } };

  render(
    <MockedProvider mocks={[
      meMock({ id: "admin", isAdmin: true, isSuperuser: false }),
      { request: listRequest, result: { data: { topics: [], topicTree: [] } } },
      {
        request: { query: CREATE_TOPIC, variables: { input: { title: topic.title, courseId } } },
        result: { data: { createTopic: topic } },
      },
      { request: listRequest, result: { data: { topics: [topic], topicTree: [] } } },
    ]}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route path="/admin/catalog/topics" element={<TopicsPage />} />
            <Route path="/admin/catalog/courses/:id/topics" element={<TopicsPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

  const title = await screen.findByRole("textbox", { name: "Быстро: название темы" });
  await user.type(title, " Бинарный поиск ");
  await user.click(screen.getByRole("button", { name: "Создать" }));

  expect(await screen.findByRole("link", { name: /Бинарный поиск/ })).toHaveAttribute(
    "href", "/admin/catalog/topics/binary-search",
  );
});

test("несовпадающий поиск университета не снимает существующую привязку", async () => {
  const user = userEvent.setup();
  const university = {
    __typename: "University", id: "uni", name: "Университет", shortName: "", city: "", country: "",
    websiteUrl: "", logoFileId: null, status: "active", createdAt: "", updatedAt: "",
  };
  const program = {
    __typename: "Program", id: "program", universityId: university.id, name: "Программа",
    shortName: "", faculty: "", degreeLevel: "other", startYear: null, status: "active",
    createdAt: "", updatedAt: "",
  };

  render(
    <MockedProvider mocks={[
      meMock({ id: "admin", isAdmin: true, isSuperuser: false }),
      { request: { query: PROGRAM_QUERY, variables: { id: program.id } }, result: { data: { program } } },
      { request: { query: UNIVERSITIES_QUERY, variables: { search: "" } }, result: { data: { universities: [university] } } },
    ]}>
      <MemoryRouter initialEntries={["/admin/catalog/programs/program"]}>
        <AuthProvider>
          <Routes>
            <Route path="/admin/catalog/programs/:id" element={<ProgramFormPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

  const input = await screen.findByPlaceholderText("Без университета");
  expect(input).toHaveValue(university.name);
  await user.type(input, " неизвестный");
  expect(input).toBeInvalid();
  expect(input.closest("label")?.querySelector('input[name="universityId"]')).toHaveValue(university.id);

  await user.clear(input);
  expect(input).toBeValid();
  expect(input.closest("label")?.querySelector('input[name="universityId"]')).toHaveValue("");
});

test("правка названия курса не меняет родительскую тему, явная очистка снимает обе связи", async () => {
  const user = userEvent.setup();
  const course = {
    __typename: "Course", id: "course", name: "Алгоритмы", slug: "algorithms", programId: null,
    description: "", semester: null, yearNumber: null, status: "active", createdAt: "", updatedAt: "",
  };
  const parent = {
    __typename: "Topic", id: "parent", courseId: course.id, parentTopicId: null, title: "Введение",
    slug: "intro", description: "", orderIndex: 0, difficulty: "basic", status: "active", createdAt: "", updatedAt: "",
  };
  const child = { ...parent, id: "child", title: "Практика", slug: "practice", parentTopicId: parent.id };

  render(
    <MockedProvider mocks={[
      meMock({ id: "admin", isAdmin: true, isSuperuser: false }),
      { request: { query: TOPIC_QUERY, variables: { id: child.id } }, result: { data: { topic: child, topicPrerequisites: [] } } },
      { request: { query: UNIVERSITIES_QUERY, variables: { search: "" } }, result: { data: { universities: [] } } },
      { request: { query: PROGRAMS_QUERY, variables: { parentId: null, search: "" } }, result: { data: { programs: [] } } },
      { request: { query: COURSES_QUERY, variables: { parentId: null, search: "" } }, result: { data: { courses: [course] } } },
      { request: { query: TOPICS_QUERY, variables: { parentId: null, search: "" } }, result: { data: { topics: [parent, child], topicTree: [] } } },
    ]}>
      <MemoryRouter initialEntries={["/admin/catalog/topics/child"]}>
        <AuthProvider>
          <Routes>
            <Route path="/admin/catalog/topics/:id" element={<TopicFormPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

  const courseInput = await screen.findByPlaceholderText("Без курса");
  const parentInput = screen.getByPlaceholderText("Без родительской темы");
  expect(parentInput).toHaveValue(parent.title);
  await user.type(courseInput, "!");
  expect(courseInput).toBeInvalid();
  await user.type(courseInput, "{backspace}");
  expect(courseInput).toBeValid();
  expect(parentInput).toHaveValue(parent.title);

  await user.clear(courseInput);
  expect(courseInput).toHaveValue("");
  expect(parentInput).toHaveValue("");
});
