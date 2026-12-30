import { FormEvent, startTransition } from "react";

// Just under the 50MB request limit in next.config.ts, leaving room for the
// form's other fields. A larger request never reaches the server action: the
// page shows the error screen and everything typed is lost.
const MAX_UPLOAD_BYTES = 49.5 * 1024 * 1024;

// React clears a <form action={...}> after every submit, including one that
// came back with an error, so the person has to type it all again. Running the
// action from onSubmit instead leaves every field as it was. Use it together
// with action={...}:
//
//   <form action={formAction} onSubmit={submitKeepingValues(formAction)}>
export function submitKeepingValues(formAction: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    // An earlier check (a confirm box, a validation message) cancelled it.
    if (event.defaultPrevented) return;
    event.preventDefault();

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);

    let uploadBytes = 0;
    for (const value of formData.values()) {
      if (value instanceof File) uploadBytes += value.size;
    }
    if (uploadBytes > MAX_UPLOAD_BYTES) {
      window.alert(
        "The selected files are too large (the limit is about 50 MB in total). Nothing was saved, and what you typed is still here."
      );
      return;
    }

    startTransition(() => formAction(formData));
  };
}
