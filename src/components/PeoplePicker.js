import React, { useLayoutEffect, useRef, useState } from "react";
import "../styles/people-picker.scss";

function nameKey(name) {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export default function PeoplePicker({ names, selected, onChange }) {
  const input = useRef(null);
  const list = useRef(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const candidate = query.trim().replace(/\s+/g, " ");
  const key = nameKey(candidate);
  const choices = new Map();
  for (const name of [...names, ...selected]) {
    const normalized = nameKey(name);
    if (normalized.includes(key)) choices.set(normalized, name);
  }
  const matches = [...choices.values()];
  const canAdd = candidate && !candidate.includes(",") && !choices.has(key);
  if (canAdd) matches.push(candidate);
  const expanded = open && matches.length > 0;

  // Keep the list inside the visible part of the dialog, including with a phone keyboard.
  useLayoutEffect(() => {
    if (!expanded) return;
    const dialog = input.current.closest(".modal");
    const viewport = window.visualViewport;
    function placeList() {
      const field = input.current.getBoundingClientRect();
      const modal = dialog.getBoundingClientRect();
      const top = viewport?.offsetTop || 0;
      const bottom = top + (viewport?.height || window.innerHeight);
      const above = field.top - Math.max(top, modal.top) - 10;
      const below = Math.min(bottom, modal.bottom) - field.bottom - 10;
      const upwards = below < 180 && above > below;
      list.current.classList.toggle("opens-above", upwards);
      list.current.style.maxHeight =
        Math.max(48, Math.min(227, upwards ? above : below)) + "px";
    }
    placeList();
    dialog.addEventListener("scroll", placeList);
    window.addEventListener("resize", placeList);
    viewport?.addEventListener("resize", placeList);
    viewport?.addEventListener("scroll", placeList);
    return () => {
      dialog.removeEventListener("scroll", placeList);
      window.removeEventListener("resize", placeList);
      viewport?.removeEventListener("resize", placeList);
      viewport?.removeEventListener("scroll", placeList);
    };
  }, [expanded, selected]);

  useLayoutEffect(() => {
    if (!expanded) return;
    if (active < 0) list.current.scrollTop = 0;
    else list.current.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [expanded, active, query]);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  function toggle(name) {
    onChange(
      selected.includes(name)
        ? selected.filter((person) => person !== name)
        : [...selected, name],
    );
    setQuery("");
    setActive(-1);
    input.current.focus({ preventScroll: true });
    setOpen(true);
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const last = matches.length - 1;
      if (event.key === "ArrowDown") setActive(active >= last ? 0 : active + 1);
      else setActive(active <= 0 ? last : active - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (expanded && matches[active]) toggle(matches[active]);
      else setOpen(true);
    }
  }

  return (
    <div className="form-field people-picker">
      <label className="form-label" htmlFor="milestone-people">
        Who was involved?
      </label>
      {selected.length > 0 && (
        <div className="picks">
          {selected.map((name) => (
            <button
              key={name}
              type="button"
              aria-label={`Remove ${name}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() =>
                onChange(selected.filter((person) => person !== name))
              }
            >
              {name}
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      <div className="search-row">
        <span className="search-glass" aria-hidden="true" />
        <input
          id="milestone-people"
          ref={input}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          maxLength={80}
          placeholder="Search or add names"
          aria-controls="people-options"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-activedescendant={
            expanded && active >= 0 ? `person-${active}` : undefined
          }
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(event.target.value.trim() ? 0 : -1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="toggle"
          tabIndex={-1}
          aria-label={expanded ? "Close list" : "Show names"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (expanded) input.current.blur();
            else {
              input.current.focus();
              setOpen(true);
            }
          }}
        >
          <span aria-hidden="true" />
        </button>
        <div
          id="people-options"
          ref={list}
          role="listbox"
          hidden={!expanded}
          aria-multiselectable="true"
          aria-label="Who was involved?"
        >
          {matches.map((name, index) => {
            const isNew = canAdd && name === candidate;
            return (
              <div
                role="option"
                key={name}
                id={`person-${index}`}
                aria-selected={selected.includes(name)}
                className={index === active ? "active" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggle(name)}
              >
                {isNew ? (
                  <>
                    <span className="plus" aria-hidden="true">
                      +
                    </span>
                    Add “{name}”
                  </>
                ) : (
                  <>
                    <span className="tick" aria-hidden="true" />
                    {name}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
