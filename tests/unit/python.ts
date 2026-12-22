import { loadPyodide } from 'pyodide';
import { createPython } from '../../src/python/host';

/** The same Python the browser uses, started once for each test file. */
export const python = createPython(await loadPyodide());
