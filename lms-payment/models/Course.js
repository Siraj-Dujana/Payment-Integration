const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema(
  {
    title:       { type: String, required: true, trim: true },
    description: { type: String, required: true },
    instructor:  { type: String, trim: true },
    thumbnail:   { type: String },

    // ── Pricing ──────────────────────────────────────────────
    isPremium: {
      type: Boolean,
      default: false,   // false = free, true = paid
    },
    price: {
      type: Number,
      default: 0,       // price in USD (e.g. 29.99)
    },

    // ── Content (simplified) ─────────────────────────────────
    category: { type: String, trim: true },
    tags:     [{ type: String, trim: true }],
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'beginner',
    },
    duration: { type: String }, // e.g. "4 hours"

    // Lessons list (titles only — full content behind access control)
    lessons: [
      {
        title:    { type: String },
        duration: { type: String },
        isFree:   { type: Boolean, default: false }, // preview lesson?
      },
    ],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    isPublished: { type: Boolean, default: false },
    totalEnrolled: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Course', courseSchema);
