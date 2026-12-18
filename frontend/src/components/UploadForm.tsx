import { useId, useState, type DragEvent, type FormEvent } from 'react';
import { formatFileSize } from '../format';
import { FileCsvIcon, UploadIcon } from './Icons';

interface Props {
  onSubmit: (file: File) => void;
  loading: boolean;
  inline?: boolean;
  activeFileName?: string | null;
}

export default function UploadForm({
  onSubmit,
  loading,
  inline = false,
  activeFileName = null,
}: Props) {
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!file || loading) return;
    onSubmit(file);
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setFile(dropped);
    }
  }

  if (inline) {
    return (
      <form
        className="topbar-file-form"
        onSubmit={submit}
        aria-label="تغییر فایل خروجی"
      >
        {activeFileName && (
          <span className="topbar-filename" dir="ltr" title={activeFileName}>
            {activeFileName}
          </span>
        )}
        <label
          htmlFor={inputId}
          className={`btn-secondary ${loading ? 'is-busy' : ''}`}
        >
          <span>{loading ? 'در حال تحلیل…' : 'تغییر فایل'}</span>
          <input
            id={inputId}
            className="visually-hidden"
            data-testid="upload-input"
            type="file"
            accept=".csv,text/csv"
            disabled={loading}
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null;
              setFile(picked);
              if (picked) {
                onSubmit(picked);
              }
            }}
          />
        </label>
        <button
          type="submit"
          className="visually-hidden"
          data-testid="analyze-button"
          disabled={loading}
          tabIndex={-1}
        >
          شروع تحلیل
        </button>
      </form>
    );
  }

  return (
    <section className="empty-stage" aria-labelledby="empty-title">
      <div className="empty-sheet">
        <div className="empty-head">
          <h1 id="empty-title" className="empty-title">
            پشتیبانی بازارچه
          </h1>
          <p className="empty-subtitle">
            خروجی روزانه پیام‌های مشتریان (CSV) را برای اولویت‌بندی و پایش مهلت ۲ ساعته بارگذاری کنید.
          </p>
        </div>

        <form className="empty-form" onSubmit={submit}>
          <label
            htmlFor={inputId}
            className={`dropzone ${dragging ? 'is-dragging' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input
              id={inputId}
              className="visually-hidden"
              data-testid="upload-input"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <span className="dropzone-icon">
              {file ? <FileCsvIcon size={18} /> : <UploadIcon size={18} />}
            </span>

            {file ? (
              <div className="dropzone-copy">
                <span className="dropzone-filename" dir="ltr">
                  {file.name}
                </span>
                <span className="dropzone-hint">
                  {formatFileSize(file.size)} · برای انتخاب فایل دیگر کلیک کنید
                </span>
              </div>
            ) : (
              <div className="dropzone-copy">
                <span className="dropzone-label">
                  فایل CSV را اینجا رها کنید یا <span className="link-inline">انتخاب کنید</span>
                </span>
                <span className="dropzone-hint">حداکثر ۲۰ مگابایت · تقویم کاری تهران</span>
              </div>
            )}
          </label>

          <button
            type="submit"
            className="btn-primary btn-block"
            data-testid="analyze-button"
            disabled={!file || loading}
          >
            {loading ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>در حال تحلیل پیام‌ها…</span>
              </>
            ) : (
              <span>شروع تحلیل</span>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
