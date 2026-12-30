"use client";

import { useActionState } from "react";
import { ContentTypeConfig } from "@/lib/contentTypes";
import { ContentFormState } from "@/app/admin/content/actions";
import { Button } from "@/components/Button";
import { ContentFileField } from "./ContentFileField";
import { TimeField } from "./TimeField";
import { RichTextField } from "./RichTextField";
import { SpeakersField } from "./SpeakersField";
import { DateField } from "./DateField";
import { submitKeepingValues } from "@/lib/keepFormValues";

const initialState: ContentFormState = {};

export function ContentForm({
  config,
  action,
  item,
}: {
  config: ContentTypeConfig;
  action: (prevState: ContentFormState, formData: FormData) => Promise<ContentFormState>;
  item?: Record<string, unknown>;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);

  return (
    <form action={formAction} onSubmit={submitKeepingValues(formAction)} className="flex flex-col gap-5">
      {config.fields.map((field) => {
        const currentValue = item?.[field.name];

        if (field.type === "checkbox") {
          return (
            <label key={field.name} className="flex items-center gap-2 text-sm font-medium text-black">
              <input
                type="checkbox"
                name={field.name}
                defaultChecked={item ? Boolean(currentValue) : false}
              />
              {field.label}
            </label>
          );
        }

        if (field.type === "checkboxes") {
          const ticked = Array.isArray(currentValue) ? currentValue : [];
          return (
            <fieldset key={field.name} className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-black">{field.label}</legend>
              {field.helpText && <p className="text-xs text-black/60">{field.helpText}</p>}
              <div className="mt-1 grid gap-2 sm:grid-cols-2">
                {field.options?.map((opt) => {
                  const value = typeof opt === "string" ? opt : opt.value;
                  return (
                    <label
                      key={value}
                      className="flex items-center gap-2 rounded-lg border border-ink/10 bg-white px-3 py-2 text-sm text-black"
                    >
                      <input type="checkbox" name={field.name} value={value} defaultChecked={ticked.includes(value)} />
                      {typeof opt === "string" ? opt : opt.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        }

        if (field.type === "file") {
          return (
            <ContentFileField
              key={field.name}
              name={field.name}
              label={field.label}
              helpText={field.helpText}
              accept={field.accept}
              uploadLabel={field.uploadLabel}
              currentValue={typeof currentValue === "string" ? currentValue : null}
            />
          );
        }

        if (field.type === "speakers") {
          return (
            <SpeakersField
              key={field.name}
              name={field.name}
              label={field.label}
              currentValue={currentValue}
            />
          );
        }

        if (field.type === "date") {
          return (
            <DateField
              key={field.name}
              name={field.name}
              label={field.label}
              required={field.required}
              noPast={field.noPast}
              currentValue={typeof currentValue === "string" ? currentValue : null}
            />
          );
        }

        if (field.type === "time") {
          return (
            <TimeField
              key={field.name}
              name={field.name}
              label={field.label}
              required={field.required}
              currentValue={typeof currentValue === "string" ? currentValue : null}
            />
          );
        }

        if (field.type === "richtext") {
          return (
            <RichTextField
              key={field.name}
              name={field.name}
              label={field.label}
              currentValue={typeof currentValue === "string" ? currentValue : null}
            />
          );
        }

        if (field.type === "textarea") {
          return (
            <label key={field.name} className="flex flex-col gap-1">
              <span className="text-sm font-medium text-black">{field.label}</span>
              <textarea
                name={field.name}
                required={field.required}
                defaultValue={typeof currentValue === "string" ? currentValue : ""}
                rows={5}
                className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
              />
            </label>
          );
        }

        if (field.type === "select") {
          return (
            <label key={field.name} className="flex flex-col gap-1">
              <span className="text-sm font-medium text-black">{field.label}</span>
              <select
                name={field.name}
                required={field.required}
                defaultValue={typeof currentValue === "string" ? currentValue : ""}
                className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
              >
                <option value="" disabled>
                  Select...
                </option>
                {field.options?.map((opt) => {
                  const value = typeof opt === "string" ? opt : opt.value;
                  const label = typeof opt === "string" ? opt : opt.label;
                  return (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </label>
          );
        }

        if (field.type === "currency") {
          // Stored in cents (same convention as every other price field in
          // this app) but entered/shown in dollars — matches how the
          // bespoke MembershipPlanForm handles price, unlike this generic
          // form's "number" type, which submits the raw value as-is.
          const dollars = typeof currentValue === "number" ? (currentValue / 100).toFixed(2) : "";
          return (
            <label key={field.name} className="flex flex-col gap-1">
              <span className="text-sm font-medium text-black">{field.label}</span>
              <input
                type="number"
                name={field.name}
                min={0}
                step={0.01}
                required={field.required}
                defaultValue={dollars}
                className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
              />
              {field.helpText && <span className="text-xs text-black/60">{field.helpText}</span>}
            </label>
          );
        }

        return (
          <label key={field.name} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-black">{field.label}</span>
            <input
              type={field.type === "number" ? "number" : "text"}
              name={field.name}
              required={field.required}
              defaultValue={
                typeof currentValue === "string" || typeof currentValue === "number" ? currentValue : ""
              }
              className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
            />
            {field.helpText && <span className="text-xs text-black/60">{field.helpText}</span>}
          </label>
        );
      })}

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <Button type="submit" className="mt-2 self-start" disabled={isPending}>
        {isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
