// Entry of the executor utility process: it has no window and no access to the database.
import { startWorker } from './worker.js';

const port = process.parentPort;
startWorker(port, String(process.env['EXECUTOR_BODY_DIR']));
