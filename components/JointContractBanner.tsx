import { useState, useRef } from "react";
import { FileText, Printer, Upload, CheckCircle2, ExternalLink } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { toast } from "sonner";
import { fetchWithAuth } from "../lib/apiClient";
import {
  getOfficialRentalAmount,
  openPrintableJointContract,
  type JointSponsorshipInfo,
} from "../lib/jointContractUtils";

interface JointContractBannerProps {
  reservation: any;
  currentUserEmail?: string;
  allowUpload?: boolean;
  onContractUploaded?: (updated: JointSponsorshipInfo) => void;
}

export function JointContractBanner({
  reservation,
  currentUserEmail,
  allowUpload = false,
  onContractUploaded,
}: JointContractBannerProps) {
  const initialJs: JointSponsorshipInfo | null = reservation?.jointSponsorship || null;
  const [jsState, setJsState] = useState<JointSponsorshipInfo | null>(initialJs);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const js = jsState || initialJs;
  const supportingLetter = reservation?.supportingLetter || null;
  if (!js?.isJointSponsored && !supportingLetter) return null;

  const rentalAmount = getOfficialRentalAmount(reservation);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUserEmail) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Contract file must be under 8MB.");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });
      const res = await fetchWithAuth("/api/joint-contract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: reservation.id,
          userEmail: currentUserEmail,
          contractFileName: file.name,
          contractDataUrl: dataUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to upload signed contract.");
        return;
      }
      if (data.jointSponsorship) {
        setJsState(data.jointSponsorship);
        onContractUploaded?.(data.jointSponsorship);
      }
      toast.success("Signed Facility Usage Contract uploaded — Accountant & GBMO notified.");
    } catch {
      toast.error("Could not upload signed contract. Please try again.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2.5">
      {supportingLetter && (
        <div className="p-3 rounded-lg border border-sky-200 bg-sky-50/75 text-xs text-sky-950 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-sky-700 shrink-0" />
            <div className="min-w-0">
              <span className="font-semibold text-sky-900">Supporting Event Letter / Proposal:</span>{" "}
              <span className="truncate">
                {supportingLetter.reference || supportingLetter.fileName || "Attached Document"}
              </span>
              {supportingLetter.fileName &&
                supportingLetter.reference &&
                supportingLetter.fileName !== supportingLetter.reference && (
                  <span className="text-sky-700 ml-1">({supportingLetter.fileName})</span>
                )}
            </div>
          </div>
          {supportingLetter.fileUrl ? (
            <a
              href={supportingLetter.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-sky-300 text-sky-800 hover:bg-sky-100 font-medium shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Document
            </a>
          ) : (
            <Badge variant="outline" className="bg-white text-sky-800 border-sky-300 text-[11px]">
              Reference Only
            </Badge>
          )}
        </div>
      )}

      {js?.isJointSponsored && (
    <div className="p-3.5 rounded-lg border border-indigo-200 bg-indigo-50/75 text-xs text-indigo-950 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 font-semibold text-indigo-900">
          <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Jointly Sponsored Activity Contract (GBMO Rule #8)</span>
        </div>
        {js.contractFileName ? (
          <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-semibold">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Signed Contract Attached
          </Badge>
        ) : (
          <Badge className="bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-semibold">
            Contract Required
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-indigo-900">
        <div>
          <span className="text-indigo-700">Outside Co-Sponsor:</span>{" "}
          <span className="font-semibold">{js.partnerName}</span>
        </div>
        <div>
          <span className="text-indigo-700">Official Rental Amount:</span>{" "}
          <span className="font-semibold">
            {rentalAmount !== null
              ? `₱${rentalAmount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`
              : "Pending Accountant Billing"}
          </span>
        </div>
      </div>

      {js.contractFileName && (
        <div className="text-[11px] text-emerald-800 bg-white/80 border border-emerald-200 rounded px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
          <span className="truncate">
            File: <strong>{js.contractFileName}</strong>
            {js.uploadedBy ? ` • Uploaded by ${js.uploadedBy}` : ""}
          </span>
          {js.contractUrl && (
            <a
              href={js.contractUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-indigo-700 hover:underline font-medium shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
              View Contract
            </a>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap pt-0.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => openPrintableJointContract(reservation)}
          className="h-7 px-2.5 text-xs bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-100"
        >
          <Printer className="w-3.5 h-3.5 mr-1.5" />
          Print / Save Contract
        </Button>

        {allowUpload && currentUserEmail && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-7 px-2.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              {uploading
                ? "Uploading…"
                : js.contractFileName
                  ? "Replace Signed Contract"
                  : "Upload Signed Contract"}
            </Button>
          </>
        )}
      </div>
    </div>
      )}
    </div>
  );
}
