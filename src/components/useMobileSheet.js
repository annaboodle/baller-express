import { useLayoutEffect, useRef } from "react";

export const isMobileSheet = () => window.matchMedia?.("(max-width: 789px)").matches;

export default function useMobileSheet(open, onClose, busy) {
  const handle = useRef(null);
  const drag = useRef(null);
  const closing = useRef(false);
  useLayoutEffect(() => {
    if (!open) return;
    const sheet = handle.current.closest(".modal");
    const viewport = window.visualViewport;
    document.documentElement.classList.add("mobile-sheet-open");
    function position() {
      const height = viewport?.height || window.innerHeight;
      const bottom = window.innerHeight - height - (viewport?.offsetTop || 0);
      sheet.style.setProperty("--visible-height", height + "px");
      sheet.style.setProperty("--keyboard", Math.max(0, bottom) + "px");
      if (!isMobileSheet()) return;
      const body = sheet.querySelector(".sheet-content");
      const target = document.activeElement;
      if (!body?.contains(target)) return;
      if (target.id === "filter-people") {
        body.scrollTop = body.scrollHeight;
      } else if (target.matches("textarea, input, select")) {
        const bounds = body.getBoundingClientRect();
        const field = target.getBoundingClientRect();
        if (field.bottom > bounds.bottom - 8) body.scrollTop += field.bottom - bounds.bottom + 8;
        else if (field.top < bounds.top + 8) body.scrollTop += field.top - bounds.top - 8;
      }
    }
    position();
    window.addEventListener("resize", position);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
      document.documentElement.classList.remove("mobile-sheet-open");
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
      drag.current = null;
      closing.current = false;
    };
  }, [open]);

  function close() {
    if (busy || closing.current) return;
    if (!isMobileSheet() || !handle.current.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    const sheet = handle.current.closest(".modal");
    const backdrop = sheet.parentElement.querySelector(".modal-bg");
    closing.current = true;
    const options = { duration: 240, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" };
    backdrop.animate([{opacity: getComputedStyle(backdrop).opacity}, {opacity: 0}], options);
    const slide = sheet.animate([
      {transform: getComputedStyle(sheet).transform},
      {transform: "translateY(105%)"}
    ], options);
    sheet.inert = true;
    slide.onfinish = () => {
      if (sheet.isConnected) onClose();
    };
  }

  function start(e) {
    if (busy || !e.isPrimary || e.button !== 0 || closing.current) return;
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const sheet = target.closest(".modal");
    sheet.style.animation = "none";
    sheet.classList.add("dragging");
    drag.current = { id: e.pointerId, start: e.clientY, time: e.timeStamp, sheet };
  }
  function move(e) {
    const current = drag.current;
    if (current?.id !== e.pointerId) return;
    current.sheet.style.setProperty("--drag", Math.max(0, e.clientY - current.start) + "px");
  }
  function end(e) {
    const current = drag.current;
    if (current?.id !== e.pointerId) return;
    drag.current = null;
    const distance = e.clientY - current.start;
    const speed = distance / Math.max(1, e.timeStamp - current.time);
    const threshold = Math.min(110, current.sheet.offsetHeight * 0.22);
    if (!busy && e.type === "pointerup" && (distance > threshold || (distance > 42 && speed > 0.65))) {
      close();
    } else {
      current.sheet.classList.remove("dragging");
      current.sheet.style.removeProperty("--drag");
    }
  }
  return {
    close,
    grip: { ref: handle, onPointerDown: start, onPointerMove: move, onPointerUp: end,
      onPointerCancel: end, onLostPointerCapture: end }
  };
}
