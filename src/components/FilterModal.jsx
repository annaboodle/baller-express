import React from "react";
import PeoplePicker from "./PeoplePicker";
import SubmissionModal from "./SubmissionModal";
import "../styles/filters.scss";

export default function FilterModal({
  filterModalOpen, updateFilterModal, filterTypes, updateFilterTypes,
  filtered, totalCount, visibleCount, names, selected, onChange, matchAll, setMatchAll, returnFocusRef
}) {
  const allTypes = filterTypes.some(option => option.checked);
  return (
    <SubmissionModal
      open={filterModalOpen}
      onClose={() => updateFilterModal(false)}
      returnFocusRef={returnFocusRef}
      titleId="filter-title"
      className="modal--filter"
      closeLabel="Close filters"
    >
      <div className="filter-heading">
        <h2 id="filter-title" className="filter-title">Filter the timeline</h2>
        <span className="filter-count" role="status" aria-atomic="true">
          {totalCount > 0 && (
            <>{filtered && `${visibleCount} of `}{totalCount} {totalCount === 1 ? "milestone" : "milestones"}</>
          )}
        </span>
      </div>
      <div className="sheet-content">
        <section className="filter-block--type">
          <div className="filter-header">
            <h3>Milestones</h3>
            <button type="button" className="check-all"
              onClick={() => updateFilterTypes(filterTypes.map(option => ({ ...option, checked: !allTypes })))}>
              {allTypes ? "Uncheck all" : "Check all"}
            </button>
          </div>
          <div className="filter filter-type">
            {filterTypes.map(({ uid, type, checked }) => (
              <div key={uid} className="form-field form-field--checkbox">
                <label className={"checkbox-container checkbox--" + type}>
                  {type}
                  <input type="checkbox" checked={checked}
                    onChange={() => updateFilterTypes(filterTypes.map(option =>
                      option.uid === uid ? { ...option, checked: !checked } : option
                    ))} />
                  <span className="checkmark" />
                </label>
              </div>
            ))}
          </div>
        </section>
        <section className="filter-block--people">
          <div className="people-heading">
            <h3><label htmlFor="filter-people">People</label></h3>
            {selected.length > 0 &&
              <button type="button" className="clear" onClick={() => onChange([])}>Clear all</button>}
            {selected.length > 1 && (
              <label className="exclusive-wrapper">
                <span className="exclusive-label">
                  Only show milestones that involve ALL people selected below
                </span>
                <span className="switch">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={matchAll}
                    onChange={(event) => setMatchAll(event.target.checked)}
                  />
                  <span className="slider round" />
                </span>
              </label>
            )}
          </div>
          <PeoplePicker filter names={names} selected={selected} onChange={onChange} />
        </section>
      </div>
    </SubmissionModal>
  );
}
