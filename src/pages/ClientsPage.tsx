import React, { useState } from 'react';
import { ArrowRight, Building2, Mail, Pencil, Search, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Link } from '../components/Shell.tsx';
import {
  Button,
  Dialog,
  EmptyState,
  NewRecordButton,
  PageHeading,
  RecordForm,
} from '../components/ui.tsx';
import type { AgencyRecord } from '../types/agency.ts';

export function ClientsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { records, deleteRecord, notify } = useWorkspace();
  const [search, setSearch] = useState('');
  const [editingClient, setEditingClient] = useState<AgencyRecord | null>(null);
  const [deletingClient, setDeletingClient] = useState<AgencyRecord | null>(null);

  const clients = records.filter(
    (r) =>
      r.kind === 'client' &&
      `${r.payload.name} ${r.payload.company ?? ''}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeading
        title="Clients"
        subtitle="Good relationships are the foundation of great work."
      >
        <Link to="/order" onNavigate={onNavigate}>
          <Button variant="outline">
            Submit an order <ArrowRight size={14} />
          </Button>
        </Link>
        <NewRecordButton kind="client" />
      </PageHeading>

      <div className="list-toolbar">
        <div className="search-field">
          <Search size={15} />
          <input
            aria-label="Search clients"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients..."
          />
        </div>
        <span className="tabular-nums">{clients.length} clients</span>
      </div>

      <div className="client-grid">
        {clients.map((client) => {
          const projectCount = records.filter(
            (r) =>
              r.kind === 'project' &&
              (r.payload.clientId === client.id ||
                (client.payload.company &&
                  r.payload.client === client.payload.company))
          ).length;
          const paymentCount = records.filter(
            (r) =>
              r.kind === 'transaction' &&
              client.payload.company &&
              r.payload.client === client.payload.company
          ).length;

          return (
            <article key={client.id} className="panel client-card">
              <div className="client-card-head">
                <span className="client-avatar">
                  {client.payload.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${client.payload.name}`}
                    onClick={() => setEditingClient(client)}
                  >
                    <Pencil size={15} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${client.payload.name}`}
                    onClick={() => setDeletingClient(client)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>

              <h3>{client.payload.name}</h3>
              <p className="client-company">
                <Building2 size={15} />
                {client.payload.company || 'Independent client'}
              </p>
              <a className="client-email" href={`mailto:${client.payload.email}`}>
                <Mail size={14} />
                {client.payload.email}
              </a>
              {client.payload.phone && (
                <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                  {client.payload.phone}
                </p>
              )}

              <div className="client-card-stats tabular-nums">
                <span>{projectCount} projects</span>
                <span>{paymentCount} payments</span>
              </div>

              <p className="client-notes">{client.payload.notes || 'No notes yet'}</p>
            </article>
          );
        })}
      </div>

      {!clients.length && (
        <EmptyState
          title="No clients yet"
          description="Add your first client to start creating projects."
        />
      )}

      <Dialog
        open={!!editingClient}
        onOpenChange={(v) => {
          if (!v) setEditingClient(null);
        }}
        title="Edit client"
        description="Update contact details and notes."
      >
        {editingClient && (
          <RecordForm
            kind="client"
            record={editingClient}
            onClose={() => setEditingClient(null)}
          />
        )}
      </Dialog>

      <Dialog
        open={!!deletingClient}
        onOpenChange={(v) => {
          if (!v) setDeletingClient(null);
        }}
        title={`Delete ${deletingClient?.payload.name ?? ''}?`}
        description="This removes the client contact. Existing project and payment records are retained."
      >
        <div className="form-footer">
          <Button variant="outline" onClick={() => setDeletingClient(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              if (!deletingClient) return;
              try {
                await deleteRecord(deletingClient.id);
                setDeletingClient(null);
                notify('Client deleted');
              } catch (err) {
                notify(
                  err instanceof Error ? err.message : 'Could not delete client',
                  'error'
                );
              }
            }}
          >
            <Trash2 size={15} /> Delete client
          </Button>
        </div>
      </Dialog>
    </>
  );
}
