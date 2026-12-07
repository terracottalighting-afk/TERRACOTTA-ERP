"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { validateNewProductFields, type AddProductErrors, type AddProductFieldName } from "@/lib/add-product-validation";

const errorsContext = createContext<AddProductErrors | null>(null);

export function useNewProductField(name: AddProductFieldName, helpId?: string) {
  const errors = useContext(errorsContext);
  const error = errors?.[name];
  const errorId = `add-product-${name}-error`;
  return {
    inCreateForm: errors !== null,
    props: {
      "aria-describedby": [helpId, error && errorId].filter(Boolean).join(" ") || undefined,
      "aria-invalid": error ? true : undefined,
    },
    feedback: error ? <span className="add-product-error" id={errorId}>{error}</span> : null,
  };
}

export function AddProductFormFields({ action, children }: {
  action: (data: FormData) => Promise<{ href: string } | AddProductErrors>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<AddProductErrors>({});
  const [pending, startTransition] = useTransition();
  const [created, setCreated] = useState(false);
  const saving = pending || created;

  function showErrors(form: HTMLFormElement, next: AddProductErrors) {
    setErrors(next);
    requestAnimationFrame(() => {
      const first = Array.from(form.elements).find((field) =>
        field instanceof HTMLElement && Boolean(next[field.getAttribute("name") as AddProductFieldName]),
      );
      if (first instanceof HTMLElement && !first.matches(":disabled")) first.focus();
      else form.querySelector<HTMLElement>("[data-product-form-feedback]")?.focus();
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const validation = validateNewProductFields(data, Boolean(form.querySelector("[data-marketing-materials]")));
    if (Object.keys(validation).length) {
      showErrors(form, validation);
      return;
    }
    setErrors({});
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof action>>;
      try {
        result = await action(data);
      } catch {
        showErrors(form, { form: "Product creation could not be completed. Try again." });
        return;
      }
      if ("href" in result) {
        setCreated(true);
        router.replace(result.href);
      } else {
        showErrors(form, result);
      }
    });
  }

  return (
    <errorsContext.Provider value={errors}>
      <form className="customer-form product-editor-form" noValidate onChange={(event) => {
        const name = (event.target as HTMLElement).getAttribute("name");
        const field = name as AddProductFieldName;
        if (errors[field] || name === "product_category_id") {
          const next = { ...errors };
          delete next[field];
          if (name === "product_category_id") {
            delete next.counts_toward_primary_showroom_default;
            delete next.primary_showroom_exclusion_reason;
          }
          setErrors(next);
        }
      }} onSubmit={submit}>
        {Object.keys(errors).length ? (
          <p className="form-alert" data-product-form-feedback role="alert" tabIndex={-1}>
            {errors.form ?? "Review the highlighted fields before continuing."}
          </p>
        ) : null}
        <input name="setup_flow" type="hidden" value="product" />
        {children}
        <div className="form-actions">
          <button className="primary-action" disabled={saving} type="submit">
            {saving ? "Creating Product…" : "Create Product & Continue"}
          </button>
          <Link className="secondary-action secondary-action--light" href="/?module=products">Cancel</Link>
        </div>
      </form>
    </errorsContext.Provider>
  );
}


export function AddProductIdentityFields() {
  const sku = useNewProductField("sku");
  const name = useNewProductField("name");
  return (
    <>
      <div>
        <label>
          <span>SKU <span aria-hidden="true">*</span></span>
          <input name="sku" required {...sku.props} />
        </label>
        {sku.feedback}
      </div>
      <div>
        <label>
          <span>Product Name <span aria-hidden="true">*</span></span>
          <input name="name" required {...name.props} />
        </label>
        {name.feedback}
      </div>
    </>
  );
}
