require('dotenv').config();
const app = require('./app');
const { initSchema } = require('./schema');

const port = Number(process.env.PORT || 4000);
// Listen first so Cloud Run sees the port open, then prepare the database.
app.listen(port, () => {
  console.log(`CampusSync API listening on port ${port}`);
  initSchema();
});
