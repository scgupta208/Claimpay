require('dotenv').config();
const { syncAllUsersToAdmin } = require('../src/lib/adminSync');

syncAllUsersToAdmin()
  .then((count) => {
    console.log(`Synced ${count} users to the admin database.`);
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
