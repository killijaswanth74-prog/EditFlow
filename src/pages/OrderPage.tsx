import React, { useState } from 'react';
import { CheckCircle2, LoaderCircle, Upload } from 'lucide-react';
import { EDITING_CATEGORIES, defaultEmployeesForCategory } from '../data/defaults.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, PageHeading } from '../components/ui.tsx';

export function OrderPage() {
  const { saveRecord, uploadFile, notify } = useWorkspace();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const val = (k: string) => String(form.get(k) ?? '');
    setSubmitting(true);

    try {
      const clientRec = await saveRecord('client', {
        name: val('client'),
        email: val('email'),
        phone: val('phone'),
        company: val('company'),
      });

      const category = val('category');
      const projectRec = await saveRecord('project', {
        name: val('name'),
        client: val('company') || val('client'),
        clientId: clientRec.id,
        category,
        notes: `${val('description')}\nSpecial instructions: ${val('instructions')}`.trim(),
        deadline: val('deadline'),
        startDate: new Date().toISOString().slice(0, 10),
        status: 'New Order',
        employees: defaultEmployeesForCategory(category),
        progress: 0,
      });

      const file = form.get('file');
      if (file instanceof File && file.size > 0) {
        await uploadFile(file, projectRec.id);
      }

      await saveRecord('activity', {
        name: `New order: ${val('name')}`,
        employee: 'client',
        date: new Date().toISOString(),
      });

      notify('Order submitted');
      setSubmitted(true);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not submit order',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeading
        title="New client order"
        subtitle="Every great project starts with a clear brief."
      />

      {submitted ? (
        <section className="order-success">
          <CheckCircle2 size={36} />
          <h2 className="text-xl font-semibold">Order submitted</h2>
          <p>Your project is now in the New Order queue.</p>
          <Button onClick={() => setSubmitted(false)}>Submit another order</Button>
        </section>
      ) : (
        <form className="order-form record-form" onSubmit={handleSubmit}>
          <h3>Client information</h3>
          <div className="form-grid">
            <label>
              Client name
              <input name="client" required />
            </label>
            <label>
              Email
              <input name="email" type="email" required />
            </label>
            <label>
              Phone
              <input name="phone" type="tel" />
            </label>
            <label>
              Company
              <input name="company" />
            </label>
          </div>

          <h3>Project details</h3>
          <label>
            Project title
            <input name="name" required />
          </label>
          <div className="form-grid">
            <label>
              Editing category
              <select name="category">
                {EDITING_CATEGORIES.map((cat) => (
                  <option key={cat}>{cat}</option>
                ))}
              </select>
            </label>
            <label>
              Deadline
              <input name="deadline" type="date" required defaultValue="2026-12-22" />
            </label>
          </div>

          <label>
            Project description
            <textarea name="description" required rows={4} />
          </label>
          <label>
            Special instructions
            <textarea name="instructions" rows={3} />
          </label>
          <label>
            Source file
            <input type="file" name="file" />
          </label>

          <Button disabled={submitting} type="submit">
            {submitting ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Upload size={15} />
            )}
            {submitting ? 'Submitting…' : 'Submit order'}
          </Button>

          <p className="capability-note">
            Orders are saved directly to your agency workspace and queued for team assignment.
          </p>
        </form>
      )}
    </>
  );
}
