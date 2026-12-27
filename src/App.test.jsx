import { fireEvent, render, waitFor, within } from "@testing-library/react";
import Papa from "papaparse";
import App from "./App";
import { SubmissionError } from "./submissions";

vi.mock("papaparse", () => ({ default: { parse: vi.fn() } }));
vi.mock("./components/TurnstileWidget", async () => {
  const ReactForMock = await import("react");
  function MockTurnstile({ action, onReady, onToken }) {
    const propsRef = ReactForMock.useRef({ onReady, onToken });
    propsRef.current = { onReady, onToken };
    ReactForMock.useEffect(() => {
      const controller = {
        execute() {
          propsRef.current.onToken(`test-token-${action}`);
        },
        reset() {},
      };
      propsRef.current.onReady(controller);
      return () => propsRef.current.onReady(null);
    }, [action]);
    return <div data-testid={`turnstile-${action}`} />;
  }
  return { default: MockTurnstile };
});

const TEST_CONFIG = {
  available: true,
  apiOrigin: "https://staging-example.workers.dev",
  siteKey: "test-public-site-key",
};

const MASTER_TIMELINE = [
  {
    event_id: "event-existing-1",
    event: "Alice and Bob met",
    precise: "Y",
    date: "01/02/2020",
    type: "intro",
    size: "m",
    people: "Alice, Bob",
  },
  {
    event: "Bob moved",
    precise: "N",
    date: "02/03/2021",
    type: "move",
    size: "l",
    people: "Bob",
  },
];

const SUBMITTED_MILESTONES = [
  {
    event: "Group trip",
    precise: "Y",
    date: "03/04/2022",
    type: "trip",
    size: "m",
    people: "Alice, Charlie",
    hide: "N",
  },
  {
    event: "Hidden spam",
    precise: "Y",
    date: "05/31/1970",
    type: "trip",
    size: "m",
    people: "Bot",
    hide: "Y",
  },
];

function defaultApi(overrides = {}) {
  return {
    submitMilestone: vi.fn(),
    submitEditProposal: vi.fn(),
    ...overrides,
  };
}

function renderApp(api = defaultApi()) {
  return {
    api,
    ...render(<App submissionConfig={TEST_CONFIG} submissionApi={api} />),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  let uuidCounter = 0;
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: {
      randomUUID: vi.fn(() => {
        uuidCounter += 1;
        return `00000000-0000-4000-8000-${String(uuidCounter).padStart(
          12,
          "0",
        )}`;
      }),
    },
  });
  Object.defineProperty(window, "crypto", {
    configurable: true,
    value: globalThis.crypto,
  });
  let feedIndex = 0;
  Papa.parse.mockImplementation((_url, { complete }) => {
    const feeds = [MASTER_TIMELINE, SUBMITTED_MILESTONES];
    const rows = feeds[feedIndex];
    feedIndex += 1;
    complete({ data: rows.map((row) => ({ ...row })) });
  });
});

test("loads, combines, sorts, and formats the current timeline feeds", async () => {
  const { container, findByText, getByText, queryByText } = renderApp();

  expect(getByText("The Baller Express")).toBeInTheDocument();
  await findByText("Group trip");

  expect(Papa.parse).toHaveBeenCalledTimes(2);
  const [masterCall, submittedCall] = Papa.parse.mock.calls;
  expect(masterCall[0]).not.toBe(submittedCall[0]);
  for (const [url, options] of Papa.parse.mock.calls) {
    expect(url).toMatch(/^https:\/\/docs\.google\.com\/spreadsheets\/.+output=csv$/);
    expect(options).toEqual(
      expect.objectContaining({
        download: true,
        header: true,
        complete: expect.any(Function),
      }),
    );
  }
  expect(queryByText("Hidden spam")).not.toBeInTheDocument();

  const descriptions = Array.from(
    container.querySelectorAll(".item .event span"),
  ).map((event) => event.textContent);
  expect(descriptions).toEqual([
    "Group trip",
    "Bob moved",
    "Alice and Bob met",
  ]);

  const approximateItem = getByText("Bob moved").closest(".item");
  expect(within(approximateItem).getByText("February")).toBeInTheDocument();
  expect(within(approximateItem).queryByText("February 3")).toBeNull();
});

test("filters loaded milestones by type", async () => {
  const { container, findByText, getByText } = renderApp();
  const tripItem = (await findByText("Group trip")).closest(".item");

  fireEvent.click(container.querySelector(".btn--orange"));
  const filterModal = getByText("Filter the timeline").closest(".modal-wrap");
  const tripFilter = within(filterModal).getByLabelText("trip");
  const moveFilter = within(filterModal).getByLabelText("move");

  fireEvent.click(tripFilter);
  expect(tripItem).toHaveClass("hide");
  expect(moveFilter).toBeChecked();
  fireEvent.click(moveFilter);
  fireEvent.click(tripFilter);
  expect(tripItem).not.toHaveClass("hide");
  expect(moveFilter).not.toBeChecked();
});

test("the people filter matches all by default and retains the choice until cleared", () => {
  const { container, getByText, getByLabelText, getByRole } = renderApp();
  const button = getByLabelText("Filter the timeline");
  const trip = getByText("Group trip").closest(".item");
  const move = getByText("Bob moved").closest(".item");
  const intro = getByText("Alice and Bob met").closest(".item");
  const select = (name) => {
    const input = getByRole("combobox");
    fireEvent.change(input, { target: { value: name } });
    fireEvent.keyDown(input, { key: "Enter" });
  };

  expect(button).not.toHaveClass("btn--filtered");
  fireEvent.click(button);
  expect(getByText("Everyone")).toBeInTheDocument();
  expect(getByText("3 milestones")).toBeInTheDocument();
  select("Alice");
  expect(getByText("2 of 3 milestones")).toBeInTheDocument();
  expect(container.querySelector(".exclusive-wrapper")).toBeNull();
  select("Bob");
  expect(getByRole("switch")).toBeChecked();
  expect(getByText("1 of 3 milestones")).toBeInTheDocument();
  expect(trip).toHaveClass("hide");
  expect(move).toHaveClass("hide");
  expect(intro).not.toHaveClass("hide");

  fireEvent.click(getByRole("switch"));
  expect(getByText("3 of 3 milestones")).toBeInTheDocument();
  expect(trip).not.toHaveClass("hide");
  expect(move).not.toHaveClass("hide");
  fireEvent.click(getByLabelText("Close filters"));
  expect(button).toHaveClass("btn--filtered");
  fireEvent.click(button);
  expect(getByRole("switch")).not.toBeChecked();
  fireEvent.click(getByText("Clear all"));
  expect(button).not.toHaveClass("btn--filtered");
  select("Bob");
  select("Alice");
  expect(getByRole("switch")).toBeChecked();
});

test("zero matches allow adjusting the same filters, without adding unknown names", () => {
  const { getByLabelText, getByRole, getByText, queryByText } = renderApp();
  const button = getByLabelText("Filter the timeline");
  fireEvent.click(button);
  const input = getByRole("combobox");
  fireEvent.change(input, { target: { value: "Unknown" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(getByText("No matches")).toBeInTheDocument();
  expect(getByText("Everyone")).toBeInTheDocument();
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.click(getByText("Uncheck all"));
  expect(getByText("0 of 3 milestones")).toBeInTheDocument();
  fireEvent.click(getByLabelText("Close filters"));
  expect(button).toHaveClass("btn--filtered");
  expect(getByText("No milestones match your filters.")).toBeInTheDocument();
  fireEvent.click(getByText("Adjust filters"));
  expect(getByLabelText("trip")).not.toBeChecked();
  fireEvent.click(getByText("Check all"));
  expect(queryByText("Adjust filters")).toBeNull();
  expect(button).not.toHaveClass("btn--filtered");
});

test("does not show the empty filter message while loading", () => {
  Papa.parse.mockImplementationOnce(() => {});
  const { getByLabelText, getByText, queryByText } = renderApp();
  fireEvent.click(getByLabelText("Filter the timeline"));
  fireEvent.click(getByText("Uncheck all"));
  fireEvent.click(getByLabelText("Close filters"));
  expect(queryByText("No milestones match your filters.")).toBeNull();
});

test("submission forms are absent until opened and are removed on close", async () => {
  const { container, findByText, getByLabelText, queryByText } = renderApp();
  await findByText("Group trip");

  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector("iframe")).toBeNull();
  expect(container.innerHTML).not.toContain("docs.google.com/forms");

  fireEvent.click(getByLabelText("Add a milestone"));
  expect(queryByText("Add a milestone", { selector: "h2" })).toBeInTheDocument();
  expect(container.querySelector("form")).not.toHaveAttribute("action");

  fireEvent.click(getByLabelText("Close add milestone form"));
  expect(container.querySelector("form")).toBeNull();
});

test("only ID-bearing milestones can open a secure edit proposal", async () => {
  const { findByText, getByLabelText, getByRole } = renderApp();
  await findByText("Group trip");

  expect(
    getByLabelText("Editing Bob moved is unavailable until migration"),
  ).toBeDisabled();

  fireEvent.click(getByLabelText("Propose an edit to Alice and Bob met"));
  const dialog = getByRole("dialog");
  expect(within(dialog).getByText("01/02/2020")).toBeInTheDocument();
  expect(within(dialog).getByText("Alice and Bob met")).toBeInTheDocument();
  expect(within(dialog).getByText("Alice, Bob")).toBeInTheDocument();
});

test("adds one person at a time and dismisses the picker before the dialog", async () => {
  const { findByText, getByLabelText, getByRole } = renderApp();
  await findByText("Group trip");
  fireEvent.click(getByLabelText("Add a milestone"));
  const dialog = within(getByRole("dialog"));
  const input = dialog.getByRole("combobox");
  const search = value => fireEvent.change(input, { target: { value } });

  search(" alice ");
  expect(dialog.queryByText(/Add “/)).toBeNull();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(dialog.getByLabelText("Remove Alice")).toBeInTheDocument();
  search("Dana, Charlie");
  expect(dialog.queryByText(/Add “/)).toBeNull();
  search("Dana");
  fireEvent.keyDown(input, { key: "Enter" });
  search("dana");
  expect(dialog.queryByText(/Add “/)).toBeNull();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(dialog.getByLabelText("Remove Dana"));
  expect(dialog.queryByLabelText("Remove Dana")).toBeNull();
  expect(dialog.getByLabelText("Remove Alice")).toBeInTheDocument();
});

// November 2022 moves an existing heading. November 2026 creates a new one.
test.each(["2022-11-17", "2026-11-17"])("submits and inserts a milestone on %s after filtering", async (date) => {
  const acceptedEvent = {
    event_id: "event-new-1",
    date,
    precise: "Y",
    event: "Dana joined the picnic",
    people: "Alice, Dana",
    type: "event",
    size: "m",
  };
  const api = defaultApi({
    submitMilestone: vi.fn().mockResolvedValue({
      ok: true,
      submissionId: "submission-new-1",
      event: acceptedEvent,
    }),
  });
  const { findByText, getByLabelText, getByRole, queryByRole } = renderApp(api);
  await findByText("Group trip");
  // Filtering can replace year headings before the next timeline insertion.
  fireEvent.click(getByLabelText("Filter the timeline"));
  const filters = within(getByRole("dialog"));
  fireEvent.click(filters.getByText("Uncheck all"));
  fireEvent.click(filters.getByText("Check all"));
  fireEvent.click(getByLabelText("Close filters"));
  fireEvent.click(getByLabelText("Add a milestone"));

  const dialog = getByRole("dialog");
  fireEvent.click(within(dialog).getByLabelText("event"));
  fireEvent.change(within(dialog).getByLabelText("When did it happen?"), {
    target: { value: date },
  });
  fireEvent.change(within(dialog).getByLabelText("What happened?"), {
    target: { value: "Dana joined the picnic" },
  });
  fireEvent.click(within(dialog).getByRole("combobox"));
  fireEvent.click(within(dialog).getByText("Alice"));
  fireEvent.change(within(dialog).getByRole("combobox"), {
    target: { value: "Dana" },
  });
  fireEvent.click(within(dialog).getByText("Add “Dana”"));
  fireEvent.change(within(dialog).getByLabelText("Your name"), {
    target: { value: "  Test Contributor  " },
  });
  fireEvent.change(within(dialog).getByLabelText("Your email"), {
    target: { value: "test@example.invalid" },
  });
  fireEvent.click(within(dialog).getByText("Submit milestone"));

  await waitFor(() => expect(api.submitMilestone).toHaveBeenCalledTimes(1));
  expect(api.submitMilestone).toHaveBeenCalledWith({
    requestId: expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    ),
    turnstileToken: "test-token-add_milestone",
    type: "event",
    date,
    approximate: false,
    description: "Dana joined the picnic",
    people: ["Alice", "Dana"],
    contributorName: "Test Contributor",
    contributorEmail: "test@example.invalid",
  });

  expect(await findByText("Dana joined the picnic")).toBeInTheDocument();
  expect(await findByText(date.slice(0, 4))).toBeInTheDocument();
  expect(await findByText("November 17")).toBeInTheDocument();
  expect(
    await findByText(
      "What a milestone! It’s officially been immortalized on the timeline.",
    ),
  ).toBeInTheDocument();

  const noticeRegion = getByRole("status").closest(
    ".submission-notice-region",
  );
  fireEvent.click(getByLabelText("Dismiss submission message"));
  expect(noticeRegion).toHaveClass("submission-notice-region--exiting");
  expect(getByRole("status")).toBeInTheDocument();
  fireEvent.animationEnd(noticeRegion);
  expect(queryByRole("status")).toBeNull();
});

test("keeps a request ID for an unchanged retry and replaces it after edits", async () => {
  const retryError = new SubmissionError(
    "network_error",
    "The submission could not reach staging. Check your connection and try again.",
    { retryable: true },
  );
  const api = defaultApi({
    submitMilestone: vi
      .fn()
      .mockRejectedValueOnce(retryError)
      .mockRejectedValueOnce(retryError)
      .mockResolvedValueOnce({
        ok: true,
        submissionId: "submission-retry",
        event: {
          event_id: "event-retry",
          date: "2026-11-17",
          precise: "Y",
          event: "Changed description",
          people: "Alice",
          type: "trip",
          size: "m",
        },
      }),
  });
  const { findByText, getByLabelText, getByRole } = renderApp(api);
  await findByText("Group trip");
  fireEvent.click(getByLabelText("Add a milestone"));
  const dialog = getByRole("dialog");
  fireEvent.click(within(dialog).getByLabelText("trip"));
  fireEvent.change(within(dialog).getByLabelText("When did it happen?"), {
    target: { value: "2026-11-17" },
  });
  const description = within(dialog).getByLabelText("What happened?");
  fireEvent.change(description, { target: { value: "First description" } });
  fireEvent.click(within(dialog).getByRole("combobox"));
  fireEvent.click(within(dialog).getByText("Alice"));

  fireEvent.click(within(dialog).getByText("Submit milestone"));
  await waitFor(() => expect(api.submitMilestone).toHaveBeenCalledTimes(1));
  fireEvent.click(within(dialog).getByText("Submit milestone"));
  await waitFor(() => expect(api.submitMilestone).toHaveBeenCalledTimes(2));

  const firstId = api.submitMilestone.mock.calls[0][0].requestId;
  const secondId = api.submitMilestone.mock.calls[1][0].requestId;
  expect(secondId).toBe(firstId);

  fireEvent.change(description, { target: { value: "Changed description" } });
  fireEvent.click(within(dialog).getByText("Submit milestone"));
  await waitFor(() => expect(api.submitMilestone).toHaveBeenCalledTimes(3));
  expect(api.submitMilestone.mock.calls[2][0].requestId).not.toBe(firstId);
});

test("sends an edit proposal privately without changing the timeline", async () => {
  const api = defaultApi({
    submitEditProposal: vi.fn().mockResolvedValue({
      ok: true,
      submissionId: "submission-edit-1",
    }),
  });
  const { container, findByText, getByLabelText, getByRole } = renderApp(api);
  await findByText("Group trip");
  const before = Array.from(
    container.querySelectorAll(".item .event span"),
  ).map((node) => node.textContent);

  fireEvent.click(getByLabelText("Propose an edit to Alice and Bob met"));
  const dialog = getByRole("dialog");
  fireEvent.click(within(dialog).getByText("The date of the milestone:"));
  fireEvent.click(within(dialog).getByText("The description:"));
  fireEvent.change(within(dialog).getByLabelText("What should be updated?"), {
    target: { value: "Move it one day and add the picnic location." },
  });
  fireEvent.click(within(dialog).getByText("Submit edit proposal"));

  await waitFor(() => expect(api.submitEditProposal).toHaveBeenCalledTimes(1));
  expect(api.submitEditProposal).toHaveBeenCalledWith({
    requestId: expect.any(String),
    turnstileToken: "test-token-edit_proposal",
    original: {
      eventId: "event-existing-1",
      date: "2020-01-02",
      description: "Alice and Bob met",
      people: ["Alice", "Bob"],
    },
    fields: ["date", "description"],
    requestedChange: "Move it one day and add the picnic location.",
  });
  expect(
    await findByText(
      "Your edit has been sent to ABC for review. Thanks for keeping the timeline honest!",
    ),
  ).toBeInTheDocument();
  const after = Array.from(
    container.querySelectorAll(".item .event span"),
  ).map((node) => node.textContent);
  expect(after).toEqual(before);
});

test("shows the approved message for a duplicate milestone", async () => {
  const api = defaultApi({
    submitMilestone: vi.fn().mockRejectedValue(
      new SubmissionError(
        "duplicate_submission",
        "This submission was already received.",
      ),
    ),
  });
  const { findByText, getByLabelText, getByRole } = renderApp(api);
  await findByText("Group trip");
  fireEvent.click(getByLabelText("Add a milestone"));

  const dialog = getByRole("dialog");
  fireEvent.click(within(dialog).getByLabelText("event"));
  fireEvent.change(within(dialog).getByLabelText("When did it happen?"), {
    target: { value: "2026-11-17" },
  });
  fireEvent.change(within(dialog).getByLabelText("What happened?"), {
    target: { value: "A milestone already sent" },
  });
  fireEvent.click(within(dialog).getByRole("combobox"));
  fireEvent.click(within(dialog).getByText("Alice"));
  fireEvent.click(within(dialog).getByText("Submit milestone"));

  expect(
    await findByText(
      "That milestone was already received. No duplicate was added.",
    ),
  ).toBeInTheDocument();
});

test("shows the approved message for a duplicate edit proposal", async () => {
  const api = defaultApi({
    submitEditProposal: vi.fn().mockRejectedValue(
      new SubmissionError(
        "duplicate_submission",
        "This submission was already received.",
      ),
    ),
  });
  const { findByText, getByLabelText, getByRole } = renderApp(api);
  await findByText("Group trip");
  fireEvent.click(getByLabelText("Propose an edit to Alice and Bob met"));

  const dialog = getByRole("dialog");
  fireEvent.click(within(dialog).getByText("The description:"));
  fireEvent.change(within(dialog).getByLabelText("What should be updated?"), {
    target: { value: "This edit proposal was already sent." },
  });
  fireEvent.click(within(dialog).getByText("Submit edit proposal"));

  expect(
    await findByText(
      "That edit proposal was already received. No duplicate was added.",
    ),
  ).toBeInTheDocument();
});
