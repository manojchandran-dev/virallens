import { Errors } from "../../shared/errors.js";

export interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** Extension + declared MIME type + magic bytes + size. None alone is trustworthy. */
export function validatePdfUpload(file: UploadedFile | undefined, maxBytes: number): asserts file is UploadedFile {
  if (!file) throw Errors.badRequest("FILE_REQUIRED", "A PDF file is required (field name: file)");
  if (file.size === 0) throw Errors.badRequest("FILE_EMPTY", "The uploaded file is empty");
  if (file.size > maxBytes) throw Errors.tooLarge(`File exceeds the ${Math.floor(maxBytes / 1024 / 1024)} MB limit`);
  if (!/\.pdf$/i.test(file.originalname)) throw Errors.unsupported("Only .pdf files are supported");
  if (file.mimetype !== "application/pdf") throw Errors.unsupported("Only application/pdf uploads are supported");
  // %PDF- may be preceded by a few bytes of junk per the spec; accept within the first 1 KiB.
  if (!file.buffer.subarray(0, 1024).includes("%PDF-")) throw Errors.unsupported("File content is not a valid PDF");
}

/** Display name only; never used to build filesystem paths. */
export function titleFromFilename(name: string): string {
  const base = name.replace(/^.*[\\/]/, "").replace(/\.pdf$/i, "").replace(/[\u0000-\u001f]/g, "").trim();
  return (base || "Untitled document").slice(0, 200);
}
