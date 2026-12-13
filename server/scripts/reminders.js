'use strict';

// Skeleton for `npm run reminders`. Reminder selection and sending arrive with rule R9.
function main(argv = process.argv.slice(2)) {
  console.log(`Reminder dispatch is not implemented yet (${argv.length} argument(s) ignored).`);
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { main };
