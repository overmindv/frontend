import { useMutation } from "@apollo/client";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Link } from "react-router-dom";
import { getErrorMessage } from "../../api/errors";
import {
  SUBMIT_IT_TASK_CODE,
  type ITCodeRunMode,
  type ITCodeSubmission,
  type ITExecutionPhaseResult,
  type ITExecutionVerdict,
  type ITProgrammingLanguage,
  type ITTask,
} from "../../api/tasks";
import { useSubmissionRecovery, submissionRetryKey } from "./useSubmissionRecovery";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";
import { ShareButton } from "../../components/progress/ShareButton";
import { CopyCodeButton } from "./CopyCodeButton";
import { TaskSolveStatusBanner, type TaskSolveStats } from "./useTaskSolveStatus";

const maxSourceFileSize = 256 * 1024;

type SolveMode = "editor" | "file";

// defaultFileNameFor возвращает каноническое имя файла решения по языку (совпадает с backend).
function defaultFileNameFor(language: ITProgrammingLanguage): string {
  return language === "python" ? "solution.py" : "main.go";
}

interface ProgrammingTaskSolveProps {
  returnPath?: string | null;
  returnLabel?: string;
  task: ITTask;
  isAuthenticated: boolean;
  userId?: string | null;
  solveStatus?: TaskSolveStats | null;
  onCodeResult?: (submission: ITCodeSubmission) => void;
}

// ProgrammingTaskSolve показывает условие и способ отправки решения
// (код из консоли либо файл) в двух равных колонках.
export function ProgrammingTaskSolve({ task, isAuthenticated, userId = null, solveStatus, onCodeResult, returnPath, returnLabel }: ProgrammingTaskSolveProps) {
  const [language, setLanguage] = useState<ITProgrammingLanguage>("python");
  const [solveMode, setSolveMode] = useState<SolveMode>("editor");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState("");
  const scope = { userId: isAuthenticated ? userId : null, taskId: task.id, taskVersionId: task.taskVersionId };
  const recovery = useSubmissionRecovery(scope);
  const { submission } = recovery;
  const fileInput = useRef<HTMLInputElement>(null);
  const lineNumbers = useRef<HTMLPreElement>(null);
  const idempotencyKeys = useRef<Partial<Record<ITCodeRunMode, string>>>({});
  const inFlight = useRef(false);
  const [preparing, setPreparing] = useState(false);
  const splitContainer = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(() => Number(localStorage.getItem("overmindv-solve-split")) || 50);
  const [draftCode, setDraftCode] = useState("");

  // sourceReady сообщает, заполнен ли источник активного способа решения.
  const sourceReady = solveMode === "editor" ? draftCode.trim() !== "" : sourceFile !== null;

  const [submitCode, submitState] = useMutation(SUBMIT_IT_TASK_CODE);

  useEffect(() => { if (submission?.status === "completed") delete idempotencyKeys.current[submission.runMode]; }, [submission]);

  useEffect(() => { if (submission) onCodeResult?.(submission); }, [submission, onCodeResult]);

  // resetAttempt очищает локальное состояние при смене языка или файла.
  const resetAttempt = () => {
    recovery.clearResult();
    setValidationError("");
    submitState.reset();
    idempotencyKeys.current = {};
  };

  // handleLanguageChange начинает попытку для выбранного формата исходника.
  const handleLanguageChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setLanguage(event.target.value as ITProgrammingLanguage);
    setSourceFile(null);
    setDraftCode("");
    resetAttempt();

    if (fileInput.current) {
      fileInput.current.value = "";
    }
  };

  // handleModeChange переключает источник решения: код из консоли либо файл.
  const handleModeChange = (mode: SolveMode) => {
    if (mode === solveMode) {
      return;
    }
    setSolveMode(mode);
    resetAttempt();
  };

  // Любое изменение черновика начинает новую попытку.
  const updateDraft = (code: string) => {
    setDraftCode(code);
    resetAttempt();
  };

  const handleEditorKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || event.nativeEvent.isComposing) return;

    const editor = event.currentTarget;
    const { selectionStart, selectionEnd, value } = editor;
    if (selectionStart !== selectionEnd) return;

    const before = value.slice(0, selectionStart);
    const line = before.slice(before.lastIndexOf("\n") + 1);
    const indent = line.match(/^[ \t]*/)?.[0] ?? "";
    const isGo = language === "go";
    const blockOpener = isGo ? "{" : ":";
    const indentUnit = isGo ? "\t" : "    ";
    const startsBlock = line.trimEnd().endsWith(blockOpener) && !line.trimStart().startsWith(isGo ? "//" : "#");
    const nextIndent = startsBlock ? indent + indentUnit : indent;
    if (nextIndent === "") return;

    const insertion = "\n" + nextIndent;
    event.preventDefault();
    // Вставка командой браузера сохраняет Ctrl/Cmd+Z для переноса с отступом.
    if (editor.ownerDocument.execCommand?.("insertText", false, insertion)) return;

    editor.setRangeText(insertion, selectionStart, selectionEnd, "end");
    updateDraft(editor.value);
  };

  // handleFileChange проверяет размер и расширение до отправки на backend.
  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;

    resetAttempt();
    setSourceFile(null);

    if (!file) {
      return;
    }

    const expectedExtension = language === "python" ? ".py" : ".go";
    if (!file.name.toLowerCase().endsWith(expectedExtension)) {
      setValidationError(`Для выбранного языка нужен файл ${expectedExtension}`);
      event.target.value = "";

      return;
    }

    if (file.size === 0) {
      setValidationError("Файл решения не должен быть пустым");
      event.target.value = "";

      return;
    }

    if (file.size > maxSourceFileSize) {
      setValidationError("Размер файла не должен превышать 256 КБ");
      event.target.value = "";

      return;
    }

    setSourceFile(file);
  };

  // handleSubmit отправляет активный источник (код из консоли либо файл)
  // по версии задачи, которую видит пользователь.
  const handleSubmit = async (runMode: ITCodeRunMode) => {
    if (inFlight.current || recovery.pending || !isAuthenticated) return;

    if (solveMode === "editor") {
      if (draftCode.trim() === "") {
        setValidationError("Введите код решения");
        return;
      }
      if (new TextEncoder().encode(draftCode).length > maxSourceFileSize) {
        setValidationError("Код не должен превышать 256 КБ");
        return;
      }
    } else if (!sourceFile) {
      setValidationError("Выберите файл решения");
      return;
    }

    const fallback = idempotencyKeys.current[runMode] ?? crypto.randomUUID();
    idempotencyKeys.current[runMode] = fallback;
    inFlight.current = true;
    setPreparing(true);
    setValidationError("");
    let mutationStarted = false;
    try {
      const retryKey = await submissionRetryKey(scope, runMode, language, solveMode === "editor" ? draftCode : sourceFile as File, fallback);
      const key = retryKey.key;
      idempotencyKeys.current[runMode] = key;
      mutationStarted = true;
      const response = await submitCode({
        variables: {
          taskId: task.id,
          input:
            solveMode === "editor"
              ? {
                  taskVersionId: task.taskVersionId,
                  idempotencyKey: key,
                  runMode,
                  language,
                  sourceCode: draftCode,
                }
              : {
                  taskVersionId: task.taskVersionId,
                  idempotencyKey: key,
                  runMode,
                  language,
                  file: sourceFile as File,
                },
        },
      });

      if (response.data?.submitITTaskCode) {
        const result = response.data.submitITTaskCode;
        recovery.track(result);
        retryKey.clear();
        if (result.status === "completed") delete idempotencyKeys.current[runMode];
      }
    } catch {
      // До мутации Apollo ещё не знает об ошибках чтения/fingerprint.
      if (!mutationStarted) setValidationError("Не удалось подготовить код к отправке. Попробуйте ещё раз.");
    } finally {
      inFlight.current = false;
      setPreparing(false);
    }
  };

  const busy = preparing || submitState.loading || recovery.pending;

  const requestError = submitState.error;

  // updateSplit изменяет ширину условия и сохраняет её для следующих задач.
  const updateSplit = (next: number) => {
    const value = Math.min(70, Math.max(30, next));
    setSplit(value);
    localStorage.setItem("overmindv-solve-split", String(value));
  };

  // startResize отслеживает горизонтальное перемещение разделителя до отпускания указателя.
  const startResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const move = (moveEvent: PointerEvent) => {
      const rect = splitContainer.current?.getBoundingClientRect();
      if (rect) updateSplit(((moveEvent.clientX - rect.left) / rect.width) * 100);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  };

  return (
    <main className="page-shell programming-solve-page">
      {solveStatus && <TaskSolveStatusBanner stats={solveStatus} />}

      <div className="programming-solve-nav">
        <Link className="back-link" to={returnPath ?? "/tasks"}>
          ← {returnLabel && returnPath ? returnLabel : "Все задачи"}
        </Link>

        <span>Версия {task.versionNumber}</span>
      </div>

      <div className="programming-solve-layout" ref={splitContainer} style={{ gridTemplateColumns: `minmax(0, ${split}fr) 10px minmax(0, ${100 - split}fr)` }}>
        <article className="programming-statement">
          <header>
            <span className="eyebrow">Задача по программированию</span>
            <h1>{task.title}</h1>
            <ShareButton path={`/tasks/${task.id}`} title={task.title} label="Поделиться задачей" />
            <p>{task.statement}</p>
          </header>

          {task.tags.length > 0 && (
            <div className="tag-list" aria-label="Теги задачи">
              {task.tags.map((tag) => (
                <span className="status-tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          )}

          <TaskExamples examples={task.examples} />
          <TaskConstraints constraints={task.constraints} />

          {task.source && (
            <a
              className="button button--ghost programming-source-link"
              href={task.source.sourceUrl}
              rel="noreferrer"
              target="_blank"
            >
              Открыть оригинал ↗
            </a>
          )}
        </article>

        <button className="solve-resizer" aria-label="Изменить ширину панелей" aria-valuemin={30} aria-valuemax={70} aria-valuenow={Math.round(split)} onPointerDown={startResize} onKeyDown={(event) => { if (event.key === "ArrowLeft") updateSplit(split - 2); if (event.key === "ArrowRight") updateSplit(split + 2); }} role="separator" type="button"><span /></button>

        <aside className="programming-workspace" aria-label="Отправка решения">
          <header>
            <div>
              <span className="eyebrow">Решение</span>
              <h2>Решение</h2>
            </div>

            <span className="programming-workspace__mode">
              {solveMode === "editor" ? "EDITOR MODE" : "FILE MODE"}
            </span>
          </header>

          <div className="programming-solve-mode" aria-label="Способ решения" role="tablist">
            <button
              disabled={busy}
              aria-selected={solveMode === "editor"}
              className={solveMode === "editor" ? "is-active" : ""}
              onClick={() => handleModeChange("editor")}
              role="tab"
              type="button"
            >
              Ввести код
            </button>
            <button
              disabled={busy}
              aria-selected={solveMode === "file"}
              className={solveMode === "file" ? "is-active" : ""}
              onClick={() => handleModeChange("file")}
              role="tab"
              type="button"
            >
              Загрузить файл
            </button>
          </div>

          <div className={`code-editor-stub${solveMode === "file" ? " code-editor-stub--file" : ""}`}>
            <div className="code-editor-stub__bar">
              <span>{defaultFileNameFor(language)}</span>
              <small>{solveMode === "editor" ? "Будет отправлено" : "Используется файл"}</small>
            </div>
            {solveMode === "editor" && draftCode.trim() !== "" && (
              <div className="code-editor-stub__actions"><CopyCodeButton code={draftCode} /></div>
            )}
            <div className="code-editor-stub__body">
              <div className="code-editor-stub__lines" aria-hidden="true">
                <pre ref={lineNumbers}>{draftCode.split("\n").map((_, index) => index + 1).join("\n")}</pre>
              </div>
              <textarea
                disabled={busy}
                aria-label="Код решения"
                onChange={(event) => updateDraft(event.target.value)}
                onKeyDown={handleEditorKeyDown}
                onScroll={(event) => {
                  if (lineNumbers.current) {
                    lineNumbers.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)`;
                  }
                }}
                placeholder={language === "python" ? "# Напишите решение здесь" : "// Напишите решение здесь"}
                spellCheck={false}
                wrap="off"
                value={draftCode}
              />
            </div>
          </div>

          <form className="code-upload-form" onSubmit={(event) => { event.preventDefault(); void handleSubmit("samples"); }}>
            <label className="field">
              <span>Язык программирования</span>
              <select disabled={busy} value={language} onChange={handleLanguageChange}>
                <option value="python">Python</option>
                <option value="go">Go</option>
              </select>
            </label>

            {solveMode === "file" && (
              <label className={`code-file-drop${sourceFile ? " has-file" : ""}`}>
                <input
                  disabled={busy}
                  accept={language === "python" ? ".py" : ".go"}
                  onChange={handleFileChange}
                  ref={fileInput}
                  type="file"
                />

                <span className="code-file-drop__icon">↥</span>
                <strong>{sourceFile ? sourceFile.name : "Выберите файл решения"}</strong>
                <small>
                  {sourceFile
                    ? `${formatFileSize(sourceFile.size)} · готов к отправке`
                    : `${language === "python" ? ".py" : ".go"}, не больше 256 КБ`}
                </small>
              </label>
            )}

            {validationError && <ErrorMessage message={validationError} />}
            {requestError && <ErrorMessage message={getErrorMessage(requestError)} />}

            {isAuthenticated ? (
              <>
                <p>Проверка примеров — пробный запуск без зачёта. Отправка решения проверяет закрытые тесты и учитывается в прогрессе.</p>
                <button className="button button--secondary" disabled={!sourceReady || busy} type="submit">
                  Проверить примеры
                </button>
                <button className="button button--primary" disabled={!sourceReady || busy} type="button" onClick={() => void handleSubmit("graded")}>
                  Отправить решение
                </button>
                {submitState.loading && <Spinner label="Отправляем…" />}
              </>
            ) : (
              <Link className="button button--primary" to="/login">
                Войти и отправить решение
              </Link>
            )}
          </form>

          {recovery.pending && (
            <section className="code-result code-result--queued" aria-live="polite">
              <p>{recovery.phase === "paused" ? "Проверка занимает больше времени. Автообновление приостановлено, отправка сохранена."
                : recovery.phase === "unavailable" ? "Статус временно недоступен. Отправка сохранена; повторно отправлять код не нужно."
                : "Отправка сохранена. Ожидаем результат проверки…"}</p>
              {(recovery.phase === "paused" || recovery.phase === "unavailable") && <button className="button button--secondary" type="button" onClick={recovery.retry}>Проверить статус</button>}
            </section>
          )}
          <div className="code-result"><Link className="back-link" to="/history">История решений</Link></div>
          {(submission || !recovery.pending) && <CodeSubmissionResult examples={task.examples} submission={submission} />}
        </aside>
      </div>
    </main>
  );
}

// TaskExamples показывает открытые тесты без скрытых ожидаемых данных.
function TaskExamples({ examples }: { examples: ITTask["examples"] }) {
  if (examples.length === 0) {
    return null;
  }

  return (
    <section className="programming-section">
      <div className="programming-section__heading">
        <span>Открытые тесты</span>
        <b>{examples.length.toString().padStart(2, "0")}</b>
      </div>

      <div className="programming-example-list">
        {examples.map((example, index) => (
          <article className="programming-example" key={`${example.input}-${index}`}>
            <strong>Тест {index + 1}</strong>

            <div>
              <span>Ввод</span>
              <pre>{example.input}</pre>
            </div>

            <div>
              <span>Ожидаемый вывод</span>
              <pre>{example.output}</pre>
            </div>

            {example.explanation && <p>{example.explanation}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}

// TaskConstraints показывает опубликованные ограничения задачи.
function TaskConstraints({ constraints }: { constraints: string[] }) {
  if (constraints.length === 0) {
    return null;
  }

  return (
    <section className="programming-section">
      <div className="programming-section__heading">
        <span>Ограничения</span>
        <b>{constraints.length.toString().padStart(2, "0")}</b>
      </div>

      <ul className="programming-constraints">
        {constraints.map((constraint) => (
          <li key={constraint}>{constraint}</li>
        ))}
      </ul>
    </section>
  );
}

// CodeSubmissionResult показывает очередь и leetcode-стиль результат sandbox:
// сводку «X из N тестов прошло» и сворачиваемые кейсы с входом, ожидаемым
// и фактическим выводом. tests[i] соответствует i-му открытому примеру задачи.
export function CodeSubmissionResult({
  examples,
  submission,
}: {
  examples: ITTask["examples"];
  submission: ITCodeSubmission | null;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());

  // Сброс раскрытых кейсов при переходе к другой попытке (сменился id submission).
  useEffect(() => {
    setExpanded(new Set());
  }, [submission?.id]);

  if (!submission) {
    return (
      <section className="code-result code-result--empty">
        <span>Результат проверки появится здесь</span>
        <small>После отправки статус проверки будет обновляться автоматически.</small>
      </section>
    );
  }

  if (submission.status === "queued") {
    return (
      <section className="code-result code-result--queued" aria-live="polite">
        <Spinner label={submission.runMode === "samples" ? "Примеры поставлены в очередь…" : "Решение поставлено в очередь…"} />
        <small>{submission.sourceFileName}</small>
      </section>
    );
  }

  // Открытые примеры (с ожидаемым выводом) — их порядок совпадает с tests[].
  const openExamples = examples.filter((example) => example.output.trim() !== "");
  const samples = submission.runMode === "samples";
  const accepted = submission.verdict === "accepted";
  const label = samples && accepted ? "Примеры пройдены" : verdictLabel(submission.verdict);
  const passedCount = submission.tests.filter((test) => test.verdict === "accepted").length;
  const totalCount = submission.tests.length;

  const toggleCase = (index: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }

      return next;
    });
  };

  return (
    <section
      className={`code-result code-result--completed ${accepted ? "is-accepted" : "is-wrong"}`}
      aria-live="polite"
    >
      <header>
        <div>
          <span>{samples ? "Проверка примеров · без зачёта" : "Оцениваемое решение"}</span>
          <span className={`code-status-chip ${accepted ? "is-accepted" : "is-wrong"}`}>
            {accepted ? "✓" : "✗"} {label}
          </span>
          <p className="code-summary">
            {samples && totalCount > 0
              ? `${passedCount} из ${totalCount} тестов прошло`
              : samples ? "Пробный запуск не учитывается в прогрессе" : "Общий результат проверки закрытых тестов"}
          </p>
        </div>
      </header>

      {submission.failure && (
        <div className="code-failure">
          <span>Не удалось завершить проверку. Попробуйте ещё раз позже.</span>
        </div>
      )}

      {samples && submission.compilation && (
        <ExecutionPhase title="Компиляция" phase={submission.compilation} />
      )}

      {samples && submission.execution && (
        <ExecutionPhase title="Выполнение" phase={submission.execution} />
      )}

      {samples && submission.tests.length > 0 && (
        <div className="code-tests">
          {submission.tests.map((test, index) => {
            const example = openExamples[index];
            const actual = test.stdout || test.stderr;
            const caseAccepted = test.verdict === "accepted";
            const isOpen = expanded.has(index);
            const mismatched =
              example !== undefined &&
              actual.trim() !== "" &&
              actual.trim() !== example.output.trim();

            return (
              <article className="code-test-case" key={test.testId}>
                <button
                  aria-expanded={isOpen}
                  className="code-test-case__header"
                  onClick={() => toggleCase(index)}
                  type="button"
                >
                  <strong>Тест {index + 1}</strong>

                  <span className={`code-status-chip ${caseAccepted ? "is-accepted" : "is-wrong"}`}>
                    {caseAccepted ? "✓" : "✗"} {verdictLabel(test.verdict)}
                  </span>

                  <span className="code-phase__metrics">
                    <span>{test.durationMs} мс</span>
                    <span>{formatFileSize(test.memoryBytes)}</span>
                  </span>

                  <span aria-hidden="true" className="code-test-case__chevron">
                    {isOpen ? "▾" : "▸"}
                  </span>
                </button>

                {isOpen && (
                  <div className="code-test-case__body">
                    {example && (
                      <div className="code-test-case__io">
                        <div>
                          <span>Вход</span>
                          <pre>{example.input || "(пусто)"}</pre>
                        </div>

                        <div>
                          <span>Ожидаемый вывод</span>
                          <pre>{example.output}</pre>
                        </div>

                        <div className={mismatched ? "is-wrong" : undefined}>
                          <span>Фактический вывод</span>
                          <pre>{actual === "" ? "(пусто)" : actual}</pre>
                        </div>
                      </div>
                    )}

                    {!example && actual !== "" && <pre>{actual}</pre>}

                    {test.stderr && <pre className="code-test-case__stderr">{test.stderr}</pre>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ExecutionPhase показывает метрики и безопасные stdout/stderr отдельной фазы.
function ExecutionPhase({ title, phase }: { title: string; phase: ITExecutionPhaseResult }) {
  return (
    <article className="code-phase">
      <header>
        <strong>{title}</strong>

        <div className="code-phase__metrics">
          {phase.exitCode != null && <span>exit {phase.exitCode}</span>}
          <span>{phase.durationMs} мс</span>
          <span>{formatFileSize(phase.memoryBytes)}</span>
        </div>
      </header>

      {(phase.stdout || phase.stderr) && <pre>{phase.stderr || phase.stdout}</pre>}
    </article>
  );
}

// verdictLabel переводит технический verdict в краткий пользовательский текст.
function verdictLabel(verdict?: ITExecutionVerdict | null) {
  const labels: Record<ITExecutionVerdict, string> = {
    accepted: "Решение принято",
    wrong_answer: "Неверный ответ",
    compilation_error: "Ошибка компиляции",
    runtime_error: "Ошибка выполнения",
    time_limit_exceeded: "Превышено время",
    memory_limit_exceeded: "Превышена память",
    output_limit_exceeded: "Слишком большой вывод",
    checker_error: "Ошибка проверяющей системы",
    infrastructure_error: "Ошибка инфраструктуры",
    cancelled: "Проверка отменена",
  };

  return verdict ? labels[verdict] : "Проверка завершена";
}

// formatFileSize форматирует размер исходника и использованной памяти.
function formatFileSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} Б`;
  }

  if (bytes < 1024 * 1024) {
    return `${Math.ceil(bytes / 1024)} КБ`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
