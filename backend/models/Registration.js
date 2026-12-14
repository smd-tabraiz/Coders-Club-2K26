const mongoose = require('mongoose');

const RegistrationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    ticketId: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
    },
    rollNo: {
      type: String,
      required: true,
    },
    branch: {
      type: String,
      required: true,
    },
    year: {
      type: Number,
      enum: [1, 2, 3, 4, null],
      default: null,
    },
    phone: {
      type: String,
      default: '',
    },
    email: {
      type: String,
      required: true,
    },
    teamName: {
      type: String,
      default: '',
    },
    teamMembers: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    customResponses: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['registered', 'attended', 'absent', 'pending', 'approved', 'rejected'],
      default: 'registered',
    },
    checkedIn: {
      type: Boolean,
      default: false,
    },
    allocatedVenue: {
      type: String,
      default: '',
      trim: true,
    },
    venueSeatLabel: {
      type: String,
      default: '',
      trim: true,
    },
    venueAllocatedAt: {
      type: Date,
      default: null,
    },
    venueMessageSentAt: {
      type: Date,
      default: null,
    },
    attendanceMarkedAt: {
      type: Date,
      default: null,
    },
    feedback: {
      rating: {
        type: Number,
        min: 1,
        max: 5,
      },
      comment: {
        type: String,
      },
    },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Ensure a logged-in user can only register once per event (optional userId for Excel pre-synced attendees)
RegistrationSchema.index(
  { userId: 1, eventId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);

module.exports = mongoose.model('Registration', RegistrationSchema);
