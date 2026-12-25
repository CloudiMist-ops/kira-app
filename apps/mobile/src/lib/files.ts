/** Hands a file to the person: the phone's share sheet if there is one, otherwise a download. */
export async function saveFile(name: string, data: BlobPart, type: string) {
  const file = new File([data], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (error) { if ((error as Error).name === 'AbortError') return; } // the person closed the sheet
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
