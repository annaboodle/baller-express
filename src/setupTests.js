import "@testing-library/jest-dom/vitest";

// React 16 otherwise listens for a prefixed animation event in jsdom.
window.AnimationEvent ??= window.Event;
