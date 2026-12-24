import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Download, X } from 'lucide-react';
import { dataUriToBlob, openPdfDocument, triggerDownloadFromDataUri } from '../utils/fileHelper';

interface DocumentViewerModalProps {
  title: string;
  fileData?: string;
  fileType?: string;
  fileName: string;
  isLoading?: boolean;
  accent?: 'blue' | 'emerald' | 'indigo' | 'amber';
  onClose: () => void;
}

export function DocumentViewerModal({
  title,
  fileData,
  fileType,
  fileName,
  isLoading = false,
  accent = 'blue',
  onClose,
}: DocumentViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const isPdf = fileType === 'application/pdf' || fileData?.startsWith('data:application/pdf');

  useEffect(() => {
    if (!fileData) {
      setBlobUrl(null);
      return;
    }
    const url = fileData.startsWith('data:')
      ? URL.createObjectURL(dataUriToBlob(fileData))
      : fileData;
    setBlobUrl(url);
    return () => {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, [fileData]);

  const btnBg =
    accent === 'emerald'
      ? 'bg-emerald-600 hover:bg-emerald-700'
      : accent === 'indigo'
      ? 'bg-indigo-600 hover:bg-indigo-700'
      : accent === 'amber'
      ? 'bg-amber-600 hover:bg-amber-700'
      : 'bg-blue-600 hover:bg-blue-700';

  const iconColor =
    accent === 'emerald'
      ? 'text-emerald-600'
      : accent === 'indigo'
      ? 'text-indigo-600'
      : accent === 'amber'
      ? 'text-amber-600'
      : 'text-blue-600';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2 sm:p-6">
      <div className="bg-white rounded-2xl max-w-4xl w-full h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className={`w-5 h-5 flex-shrink-0 ${iconColor}`} />
            <span className="font-bold text-xs sm:text-sm text-slate-800 truncate">{title}</span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {fileData && isPdf && (
              <button
                type="button"
                onClick={() => openPdfDocument(fileData, fileName)}
                className="px-2.5 sm:px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open PDF</span>
              </button>
            )}
            {fileData && (
              <button
                type="button"
                onClick={() => triggerDownloadFromDataUri(fileData, fileName)}
                className={`px-2.5 sm:px-3 py-1 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer ${btnBg}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 overflow-auto p-3 sm:p-4 flex flex-col items-center justify-center">
          {isLoading ? (
            <div className="text-center space-y-2">
              <div
                className={`w-8 h-8 border-2 border-t-transparent rounded-full animate-spin mx-auto ${
                  accent === 'emerald' ? 'border-emerald-600' : 'border-blue-600'
                }`}
              />
              <p className="text-xs font-semibold text-slate-500">Loading document...</p>
            </div>
          ) : !fileData || !blobUrl ? (
            <p className="text-xs text-slate-500">Document file could not be loaded.</p>
          ) : isPdf ? (
            <div className="w-full h-full flex flex-col gap-2">
              <div className="md:hidden bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700">
                  Tap Open PDF for full-screen mobile view
                </span>
                <button
                  type="button"
                  onClick={() => openPdfDocument(fileData, fileName)}
                  className={`px-3 py-1.5 text-white font-bold rounded-lg flex items-center gap-1 flex-shrink-0 cursor-pointer ${btnBg}`}
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open PDF
                </button>
              </div>
              <iframe
                src={blobUrl}
                className="w-full flex-1 rounded-xl border border-slate-300 bg-white"
                title={title}
              />
            </div>
          ) : (
            <img
              src={blobUrl}
              alt={fileName}
              className="max-w-full max-h-full object-contain rounded-xl shadow-lg"
            />
          )}
        </div>
      </div>
    </div>
  );
}
