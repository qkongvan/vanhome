import fs from 'fs';
const content = fs.readFileSync('services/kocReviewService.ts', 'utf8');
const lines = content.split('\n');
// We want to remove lines 349 to 388.
// Index of 349 is 348.
// Number of lines = 388 - 349 + 1 = 40.
lines.splice(348, 40); 
fs.writeFileSync('services/kocReviewService.ts', lines.join('\n'));
