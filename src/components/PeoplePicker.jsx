import React, { useLayoutEffect, useRef, useState } from "react";
import { isMobileSheet } from "./useMobileSheet";
import "../styles/people-picker.scss";

function nameKey(name) {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export default function PeoplePicker({ names, selected, onChange, filter = false }) {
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
  const canAdd = !filter && candidate && !candidate.includes(",") && !choices.has(key);
  if (canAdd) matches.push(candidate);
  const everyone = filter && selected.length === 0;
  const expanded = open && (filter || matches.length > 0);

  // Keep the list inside the visible part of the dialog, including with a phone keyboard.
  useLayoutEffect(() => {
    if (!expanded) return;
    const dialog = input.current.closest(".modal");
    const viewport = window.visualViewport;
    const body = input.current.closest(".sheet-content");
    // New name chips can push the search field below the keyboard.
    if (!filter && body?.clientHeight && document.activeElement === input.current) {
      const bounds = body.getBoundingClientRect();
      const field = input.current.getBoundingClientRect();
      if (field.bottom > bounds.bottom - 8) body.scrollTop += field.bottom - bounds.bottom + 8;
      else if (field.top < bounds.top + 8) body.scrollTop += field.top - bounds.top - 8;
    }
    function placeList() {
      if (filter && body && isMobileSheet()) {
        const menu = list.current;
        const row = input.current.parentElement;
        const picker = row.parentElement;
        for (const prop of ["position", "top", "left", "bottom", "width", "max-height"]) {
          menu.style.removeProperty(prop);
        }
        body.scrollTop = body.scrollHeight;
        const available = row.getBoundingClientRect().top - body.getBoundingClientRect().top;
        const chips = row.getBoundingClientRect().top - picker.getBoundingClientRect().top;
        const gap = available - chips >= 60 ? chips : 0;
        menu.style.setProperty("--list-bottom", "calc(100% + " + (gap + 5) + "px)");
        menu.style.setProperty("--list-height", Math.min(227, Math.max(46, available - gap - 9)) + "px");
        return;
      }
      const field = input.current.getBoundingClientRect();
      const modal = body && body.clientHeight ? body.getBoundingClientRect() : dialog.getBoundingClientRect();
      const top = viewport?.offsetTop || 0;
      const bottom = top + (viewport?.height || window.innerHeight);
      if (filter) {
        // Keep the chips and toggle usable on short screens with the count present.
        const pickerTop = input.current.closest(".people-picker").getBoundingClientRect().top;
        const anchorTop = pickerTop - top >= 58 ? pickerTop : field.top;
        const up = bottom - field.bottom < 104 && anchorTop - top > bottom - field.bottom;
        const space = up ? anchorTop - top : bottom - field.bottom;
        Object.assign(list.current.style, {
          position: "fixed", left: field.left + "px", width: field.width + "px",
          top: up ? "auto" : field.bottom + "px",
          bottom: up ? (window.innerHeight - anchorTop + 5) + "px" : "auto",
          maxHeight: Math.max(44, Math.min(227, space - 12)) + "px"
        });
        return;
      }
      const above = field.top - Math.max(top, modal.top) - 10;
      const below = Math.min(bottom, modal.bottom) - field.bottom - 10;
      const upwards = below < 180 && above > below;
      list.current.classList.toggle("opens-above", upwards);
      list.current.style.maxHeight =
        Math.max(48, Math.min(227, upwards ? above : below)) + "px";
    }
    placeList();
    const observer = body && window.ResizeObserver ? new ResizeObserver(placeList) : null;
    if (observer) observer.observe(body);
    if (!filter) body?.addEventListener("scroll", placeList);
    dialog.addEventListener("scroll", placeList);
    window.addEventListener("resize", placeList);
    viewport?.addEventListener("resize", placeList);
    viewport?.addEventListener("scroll", placeList);
    return () => {
      observer?.disconnect();
      body?.removeEventListener("scroll", placeList);
      dialog.removeEventListener("scroll", placeList);
      window.removeEventListener("resize", placeList);
      viewport?.removeEventListener("resize", placeList);
      viewport?.removeEventListener("scroll", placeList);
    };
  }, [expanded, selected, filter]);

  useLayoutEffect(() => {
    if (!expanded) return;
    if (active < 0) list.current.scrollTop = 0;
    else {
      const option = list.current.children[active];
      if (!option) return;
      const bounds = list.current.getBoundingClientRect();
      const item = option.getBoundingClientRect();
      if (item.bottom > bounds.bottom) list.current.scrollTop += item.bottom - bounds.bottom;
      else if (item.top < bounds.top) list.current.scrollTop += item.top - bounds.top;
    }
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
      {!filter && <label className="form-label" htmlFor="milestone-people">
        Who was involved?
      </label>}
      {(everyone || selected.length > 0) && (
        <div className="picks">
          {everyone && <span id="filter-everyone" className="everyone-chip">Everyone</span>}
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
          id={filter ? "filter-people" : "milestone-people"}
          ref={input}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          maxLength={80}
          placeholder={filter ? (everyone ? "Search for specific people" : "Search names") : "Search or add names"}
          aria-describedby={everyone ? "filter-everyone" : undefined}
          aria-controls="people-options"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-activedescendant={
            expanded && matches[active] ? `person-${active}` : undefined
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
          aria-label={filter ? "People" : "Who was involved?"}
        >
          {!matches.length && filter && <div role="option" aria-disabled="true" aria-selected="false">No matches</div>}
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
