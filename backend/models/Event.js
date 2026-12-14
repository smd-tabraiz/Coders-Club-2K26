const mongoose = require('mongoose');

const EventSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please add an event name'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Please add a category'],
      trim: true,
      minlength: [2, 'Category must be at least 2 characters'],
      maxlength: [50, 'Category cannot exceed 50 characters'],
    },
    banner: {
      type: String,
      default: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&auto=format&fit=crop&q=60',
    },
    posters: {
      type: [String],
      default: [],
    },
    description: {
      type: String,
      required: [true, 'Please add a description'],
    },
    venue: {
      type: String,
      required: [true, 'Please add a venue'],
    },
    date: {
      type: Date,
      required: [true, 'Please add a date'],
    },
    time: {
      type: String,
      required: [true, 'Please add a time'],
    },
    registrationFee: {
      type: Number,
      default: 0,
    },
    maxParticipants: {
      type: Number,
      required: [true, 'Please add max participants'],
    },
    teamConfig: {
      mode: {
        type: String,
        enum: ['individual', 'fixed', 'range'],
        default: 'individual',
      },
      minSize: {
        type: Number,
        default: 1,
        min: 1,
      },
      maxSize: {
        type: Number,
        default: 1,
        min: 1,
      },
    },
    teamConstraints: {
      allowedYears: {
        type: [Number],
        default: [1, 2, 3, 4],
      },
      allowedBranches: {
        type: [String],
        default: [],
      },
      yearRules: [
        {
          year: { type: Number, enum: [1, 2, 3, 4], required: true },
          ruleType: { type: String, enum: ['min', 'max', 'exact'], required: true },
          count: { type: Number, min: 0, required: true },
        },
      ],
      customNote: {
        type: String,
        default: '',
      },
    },
    studentFields: {
      collectFor: {
        type: String,
        enum: ['leader', 'all'],
        default: 'all',
      },
      standardFields: {
        rollNo: { type: Boolean, default: true },
        branch: { type: Boolean, default: true },
        year: { type: Boolean, default: true },
        phone: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      customFields: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          type: {
            type: String,
            enum: ['text', 'number', 'email', 'url', 'select'],
            default: 'text',
          },
          required: { type: Boolean, default: false },
          options: { type: [String], default: [] },
          placeholder: { type: String, default: '' },
        },
      ],
    },
    coordinators: [
      {
        name: { type: String, required: true },
        phone: { type: String, required: true },
        email: { type: String },
      },
    ],
    sponsors: [
      {
        name: String,
        logo: String,
      },
    ],
    rules: {
      type: [String],
      default: [],
    },
    resources: [
      {
        title: String,
        url: String,
      },
    ],
    status: {
      type: String,
      enum: ['upcoming', 'ongoing', 'completed'],
      default: 'upcoming',
    },
    revenue: {
      type: Number,
      default: 0,
    },
    results: [
      {
        position: { type: Number },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: { type: String },
      },
    ],
    participantsExcelMeta: {
      fileName: { type: String, default: '' },
      syncedAt: { type: Date, default: null },
      syncedCount: { type: Number, default: 0 },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Event', EventSchema);
