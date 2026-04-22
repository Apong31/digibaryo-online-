const express = require('express');
const path = require('path');
const app = express();

app.use(express.static(path.join(__dirname)));

app.listen(8000, () => {
  console.log('Server running at http://localhost:8000');
});