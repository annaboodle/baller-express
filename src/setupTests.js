import "@testing-library/jest-dom/vitest";

// Let React listen for the standard animation event in jsdom.
window.AnimationEvent ??= window.Event;
