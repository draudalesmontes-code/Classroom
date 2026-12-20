"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { classLengthLabel } from "@/lib/lesson-context";

const LEVELS = [
  "Ages 4–6 (Early primary)",
  "Ages 6–8 (Lower primary)",
  "Ages 8–10 (Upper primary)",
  "Ages 10–12 (5th–6th grade)",
  "Ages 12–14 (Middle school / 1º–2º ESO)",
  "Ages 14–16 (High school / 3º–4º ESO)",
  "Ages 16–18 (Upper high school / Bachillerato)",
  "Ages 18+ (University / Adult)",
];
const LANGUAGES = ["English", "Español"];
const DENSITIES = [
  { value: "light", label: "Light" },
  { value: "balanced", label: "Balanced" },
  { value: "detailed", label: "Detailed" },
];

export function LessonFields({
  idPrefix,
  namePrefix = "",
  variant,
  week,
  days,
  onDays,
  minutes,
  onMinutes,
}: {
  idPrefix: string;
  namePrefix?: string;
  variant: "context" | "more";
  week: boolean;
  days: number;
  onDays: (days: number) => void;
  minutes: number | null;
  onMinutes: (minutes: number | null) => void;
}) {
  const [fileNames, setFileNames] = useState<string[]>([]);
  const id = (field: string) => `${idPrefix}-${field}`;
  const name = (field: string) => (namePrefix ? `${namePrefix}${field[0]!.toUpperCase()}${field.slice(1)}` : field);

  const level = (
    <div>
      <label htmlFor={id("level")}>Student age</label>
      <select id={id("level")} name={name("level")} defaultValue="">
        <option value="">Choose…</option>
        {LEVELS.map((level) => (
          <option key={level}>{level}</option>
        ))}
      </select>
    </div>
  );
  const language = (
    <div>
      <label htmlFor={id("language")}>Slide language</label>
      <select id={id("language")} name={name("slideLanguage")} defaultValue="">
        <option value="">Choose…</option>
        {LANGUAGES.map((language) => (
          <option key={language}>{language}</option>
        ))}
      </select>
    </div>
  );
  const density = (
    <div>
      <label htmlFor={id("density")}>Text density</label>
      <select id={id("density")} name={name("textDensity")} defaultValue="">
        <option value="">Choose…</option>
        {DENSITIES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
  const goals = (
    <div className="span-all">
      <label htmlFor={id("goals")}>Learning goals</label>
      <input id={id("goals")} name={name("learningGoals")} type="text" maxLength={800} placeholder="e.g. Explain evaporation and condensation" />
    </div>
  );
  const length = (
    <div className="span-all">
      <div className="length-head">
        <label htmlFor={id("length")}>Class length</label>
        <output htmlFor={id("length")}>{minutes === null ? "Not set" : classLengthLabel(minutes)}</output>
      </div>
      <div className="length-row">
        <input
          id={id("length")}
          type="range"
          min={15}
          max={90}
          step={5}
          value={minutes ?? 45}
          className={minutes === null ? "length-unset" : undefined}
          aria-valuetext={minutes === null ? "Not set" : `${minutes} minutes`}
          onPointerDown={() => {
            if (minutes === null) onMinutes(45);
          }}
          onChange={(event) => onMinutes(Number(event.target.value))}
        />
        {minutes !== null ? (
          <button className="text-button" type="button" onClick={() => onMinutes(null)}>
            Clear
          </button>
        ) : null}
      </div>
      {minutes !== null ? <input type="hidden" name={name("classMinutes")} value={minutes} /> : null}
      <div className="length-scale">
        <span>15 min</span>
        <span>90 min</span>
      </div>
    </div>
  );
  const policy = (
    <fieldset className="span-all policy">
      <legend>Use only my sources</legend>
      <div className="policy-row">
        <label>
          <input type="radio" name={name("sourcePolicy")} value="sources-only" />
          <span>Use only my sources</span>
        </label>
        <label>
          <input type="radio" name={name("sourcePolicy")} value="general-knowledge" />
          <span>May add general knowledge</span>
        </label>
      </div>
    </fieldset>
  );
  const remaining = (
    <>
      <div className="span-all">
        <label htmlFor={id("prior")}>Extra instructions</label>
        <textarea
          id={id("prior")}
          name={name("priorKnowledge")}
          rows={3}
          maxLength={800}
          className="lesson-textarea"
          placeholder="Pacing, tone, activities to include, or what students already know…"
        />
      </div>
      <div className="span-all">
        <label htmlFor={id("standard")}>Curriculum or standard</label>
        <textarea id={id("standard")} name={name("curriculum")} rows={3} maxLength={2000} className="lesson-textarea" />
      </div>
    </>
  );

  if (variant === "more") {
    return (
      <div className="field-grid">
        {level}
        {language}
        {density}
        {goals}
        {length}
        {policy}
        {remaining}
      </div>
    );
  }

  return (
    <div className="field-grid">
      <div className="span-all">
        <label htmlFor={id("topic")}>Topic</label>
        <input id={id("topic")} name="topic" type="text" maxLength={140} placeholder="e.g. The water cycle" />
      </div>
      {level}
      {language}
      {density}
      {week ? (
        <div className="span-all">
          <div id={id("days-label")}>How many days?</div>
          <div className="day-picker compact" role="group" aria-labelledby={id("days-label")}>
            {[1, 2, 3, 4, 5].map((day) => (
              <label key={day} className="day-choice">
                <input
                  type="radio"
                  name={`${idPrefix}-days`}
                  value={day}
                  checked={days === day}
                  onChange={() => onDays(day)}
                  aria-label={day === 1 ? "1 day" : `${day} days`}
                />
                <span>{day}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {length}
      {goals}
      <div className="span-all">
        <label htmlFor={id("sources")}>Sources (links or files)</label>
        <div className="source-row">
          <input id={id("sources")} name="sourceLinks" type="text" maxLength={2000} placeholder="Paste a link, e.g. https://…" />
          <button className="attach-files" type="button" onClick={() => document.getElementById(id("files"))?.click()}>
            <Icon name="clip" size={18} />
            Attach files
          </button>
          <input
            id={id("files")}
            className="visually-hidden"
            name="contextFiles"
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            multiple
            onChange={(event) => setFileNames(Array.from(event.target.files ?? []).map((file) => file.name))}
          />
        </div>
        {fileNames.length > 0 ? <p className="fine">Attached: {fileNames.join(", ")}</p> : null}
      </div>
      {policy}
      {remaining}
    </div>
  );
}
