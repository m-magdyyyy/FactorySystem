#!/usr/bin/env node
// Simple Express server for license activation
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

// Parse JSON bodies
app.use(express.json());

// In-memory licenses store (null = available)
const licenses = {
  'KEY-123': null,
  'KEY-456': 'used-hwid'
};

// POST /activate
app.post('/activate', (req, res) => {
  try {
    const { licenseKey, hardwareId } = req.body || {};

    if (!licenseKey || !hardwareId) {
      return res.status(400).json({ status: 'error', message: 'licenseKey and hardwareId are required' });
    }

    if (!(licenseKey in licenses)) {
      return res.status(404).json({ status: 'error', message: 'License key not found' });
    }

    const current = licenses[licenseKey];

    // Available: bind to provided hardwareId
    if (current === null) {
      licenses[licenseKey] = hardwareId;
      return res.json({ status: 'success', message: 'Activation successful' });
    }

    // Already bound to same hardwareId -> allow reactivation
    if (current === hardwareId) {
      return res.json({ status: 'success', message: 'Reactivation successful' });
    }

    // Bound to different hardwareId
    return res.status(403).json({ status: 'error', message: 'License key already used on another device' });
  } catch (err) {
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  console.log(`License server listening on port ${PORT}`);
});
