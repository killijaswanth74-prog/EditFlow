import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Download,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  Palette,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react';
import { EDITING_CATEGORIES, defaultEmployeesForCategory } from '../data/defaults.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, PageHeading } from '../components/ui.tsx';

const STUDIO_ICONS = [Video, ImageIcon, Palette, AudioLines, FileText];

export function StudioPage() {
  const { records, uploadFile, runAiAssist, notify } = useWorkspace();
  const [category, setCategory] = useState<string>('Photo editing');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [brief, setBrief] = useState('');
  const [aiResult, setAiResult] = useState('');
  const [projectId, setProjectId] = useState('');
  const [busy, setBusy] = useState(false);

  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !img.naturalWidth) return;
    const scale = Math.min(1, 2400 / img.naturalWidth);
    canvas.width = img.naturalWidth * scale;
    canvas.height = img.naturalHeight * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
  }, [brightness, contrast, saturation]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas, previewUrl]);

  async function handleRunAi() {
    if (brief.trim().length < 5) return;
    setBusy(true);
    try {
      const empId =
        category === 'Document editing'
          ? 'quality'
          : (defaultEmployeesForCategory(category)[0] ?? 'creative');
      const res = await runAiAssist({
        employeeId: empId,
        instructions: `Category: ${category}\n${brief}`,
        projectId: projectId || undefined,
      });
      setAiResult(res.output);
      notify('AI output generated');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'The AI request could not complete.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Editing studio"
        subtitle="A focused space for your next creative project."
      />

      <div className="studio-tabs">
        {EDITING_CATEGORIES.map((cat, idx) => {
          const Icon = STUDIO_ICONS[idx] ?? FileText;
          return (
            <Button
              key={cat}
              variant="ghost"
              className={category === cat ? 'tab-active' : ''}
              onClick={() => {
                setCategory(cat);
                setFile(null);
                setAiResult('');
              }}
            >
              <Icon size={15} />
              {cat}
            </Button>
          );
        })}
      </div>

      <div className="studio-layout">
        <section className="studio-workspace">
          <div className="studio-heading">
            <h3>
              {category === 'Photo editing'
                ? 'Photo adjustments'
                : category === 'Graphic design'
                  ? 'Design brief'
                  : category === 'Document editing'
                    ? 'Document proofreading'
                    : 'Media workspace'}
            </h3>
            <span className="subtle-chip">
              {category === 'Photo editing'
                ? 'Browser processing'
                : 'AI text assistance'}
            </span>
          </div>

          {category !== 'Graphic design' && (
            <label className={`studio-upload ${file ? 'has-file' : ''}`}>
              <div className="flex flex-col items-center gap-1">
                <Upload size={26} />
                <strong>{file ? file.name : 'Choose your source file'}</strong>
                <span>
                  {category === 'Photo editing'
                    ? 'JPG, PNG or WEBP'
                    : category === 'Document editing'
                      ? 'Plain text (.txt)'
                      : 'Video or audio file'}{' '}
                  · up to 10 MB
                </span>
              </div>
              <input
                aria-label="Upload studio file"
                type="file"
                accept={
                  category === 'Photo editing'
                    ? 'image/*'
                    : category === 'Video editing'
                      ? 'video/*'
                      : category === 'Audio editing'
                        ? 'audio/*'
                        : '.txt'
                }
                onChange={async (e) => {
                  const chosen = e.target.files?.[0];
                  if (!chosen) return;
                  if (chosen.size > 10 * 1024 * 1024) {
                    notify('Files must be 10 MB or smaller', 'error');
                    return;
                  }
                  setFile(chosen);
                  if (category === 'Document editing') {
                    setBrief(await chosen.text());
                  }
                }}
              />
            </label>
          )}

          {previewUrl && category === 'Photo editing' && (
            <div className="photo-previews">
              <div>
                <span>Original</span>
                <img
                  ref={imgRef}
                  src={previewUrl}
                  alt="Original uploaded photo"
                  onLoad={drawCanvas}
                />
              </div>
              <div>
                <span>Adjusted</span>
                <canvas ref={canvasRef} aria-label="Adjusted photo preview" />
              </div>
            </div>
          )}

          {previewUrl && category === 'Video editing' && (
            <video src={previewUrl} controls className="media-preview" />
          )}

          {previewUrl && category === 'Audio editing' && (
            <audio src={previewUrl} controls className="audio-preview" />
          )}

          {category === 'Photo editing' && (
            <>
              <div className="adjustments">
                {[
                  { name: 'Brightness', value: brightness, set: setBrightness },
                  { name: 'Contrast', value: contrast, set: setContrast },
                  { name: 'Saturation', value: saturation, set: setSaturation },
                ].map((ctrl) => (
                  <label key={ctrl.name}>
                    <span>
                      <span>{ctrl.name}</span>
                      <strong>{ctrl.value}%</strong>
                    </span>
                    <input
                      aria-label={ctrl.name}
                      type="range"
                      min="0"
                      max="200"
                      value={ctrl.value}
                      onChange={(e) => ctrl.set(Number(e.target.value))}
                    />
                  </label>
                ))}
              </div>
              <Button
                disabled={!file}
                variant="outline"
                onClick={() => {
                  const canvas = canvasRef.current;
                  if (!canvas) return;
                  canvas.toBlob((blob) => {
                    if (!blob) return;
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = 'editflow-adjusted.png';
                    a.click();
                    URL.revokeObjectURL(a.href);
                  });
                }}
              >
                <Download size={15} /> Download adjusted image
              </Button>
            </>
          )}

          {aiResult && (
            <div className="ai-result">
              <h3>
                {category === 'Document editing'
                  ? 'Revised document'
                  : 'Creative instructions'}
              </h3>
              <p className="prewrap">{aiResult}</p>
              <Button
                variant="outline"
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(
                    new Blob([aiResult], { type: 'text/plain' })
                  );
                  a.download = 'editflow-output.txt';
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                <Download size={15} /> Download text
              </Button>
            </div>
          )}
        </section>

        <aside className="studio-instructions">
          <h3>Project instructions</h3>
          <label>
            Link to project
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">Choose a project</option>
              {records
                .filter((r) => r.kind === 'project')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.payload.name}
                  </option>
                ))}
            </select>
          </label>

          <label>
            {category === 'Document editing' ? 'Text to proofread' : 'Creative brief'}
            <textarea
              rows={8}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder={
                category === 'Document editing'
                  ? 'Paste text or upload a .txt document...'
                  : 'Describe the style, audience and desired outcome...'
              }
            />
          </label>

          <Button
            disabled={busy || brief.trim().length < 5}
            onClick={() => void handleRunAi()}
          >
            {busy ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Sparkles size={15} />
            )}
            {busy
              ? 'Preparing output…'
              : category === 'Document editing'
                ? 'Proofread with AI'
                : 'Prepare AI editing plan'}
          </Button>

          {file && (
            <Button
              variant="outline"
              disabled={!projectId || busy}
              onClick={async () => {
                if (!file || !projectId) return;
                setBusy(true);
                try {
                  await uploadFile(file, projectId);
                  notify('Source file saved to project');
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : 'Upload failed',
                    'error'
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Upload size={15} /> Save source to project
            </Button>
          )}

          <div className="capability-note">
            <strong>Available now</strong>
            <p>
              {category === 'Photo editing'
                ? 'Real brightness, contrast and saturation adjustments. AI provides editing guidance only.'
                : category === 'Document editing'
                  ? 'AI proofreading of supplied text with downloadable output.'
                  : 'File preview, project file attachments and AI creative instructions.'}
            </p>
            <p>AI requests run only when requested.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
