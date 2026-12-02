import app from './index.js';
const port = Number(process.env.HIMRI_PORT || 5005);
app.listen(port, () => console.log(`HiMRI API listening on http://localhost:${port}`));
