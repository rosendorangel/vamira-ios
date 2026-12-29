/**
 * Where the reader was in the library before opening a document: which filters, how far down, which row.
 * It lives in memory only, belongs to one workspace, and is dropped when the workspace changes.
 */
interface Place { ws: string; search: string; y: number; id: string }
let place: Place | null = null;
export const keepPlace = (p: Place) => { place = p; };
export const placeIn = (ws: string) => (place?.ws === ws ? place : null);
export const dropPlace = () => { place = null; };
