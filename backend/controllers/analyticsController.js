const User = require('../models/User');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Gallery = require('../models/Gallery');
const Team = require('../models/Team');
const Certificate = require('../models/Certificate');

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

exports.getPublicStats = async (req, res, next) => {
  try {
    const [
      activeMembers,
      totalEvents,
      upcomingEvents,
      totalRegistrations,
      totalGallery,
      totalTeams,
      totalCertificates,
    ] = await Promise.all([
      User.countDocuments({ role: { $in: ['member', 'student'] }, isActive: { $ne: false } }),
      Event.countDocuments({}),
      Event.countDocuments({ status: 'upcoming' }),
      Registration.countDocuments({ status: { $ne: 'rejected' } }),
      Gallery.countDocuments({}),
      Team.countDocuments({}),
      Certificate.countDocuments({}),
    ]);

    res.json({
      success: true,
      data: {
        activeMembers,
        totalEvents,
        upcomingEvents,
        totalRegistrations,
        totalGallery,
        totalTeams,
        totalCertificates,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getOverviewStats = async (req, res, next) => {
  try {
    const [totalUsers, totalMembers, activeMembers, totalEvents, totalRegistrations, revenueAgg] =
      await Promise.all([
        User.countDocuments({}),
        User.countDocuments({ role: { $in: ['member', 'student'] } }),
        User.countDocuments({ role: { $in: ['member', 'student'] }, isActive: { $ne: false } }),
        Event.countDocuments({}),
        Registration.countDocuments({ status: { $ne: 'rejected' } }),
        Event.aggregate([{ $group: { _id: null, total: { $sum: '$revenue' } } }]),
      ]);

    const totalRevenue = revenueAgg.length > 0 ? revenueAgg[0].total : 0;

    res.json({
      success: true,
      data: {
        totalUsers,
        totalMembers,
        activeMembers,
        totalEvents,
        totalRegistrations,
        revenue: totalRevenue,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getMemberGrowth = async (req, res, next) => {
  try {
    const year = parseInt(req.query.year, 10) || new Date().getFullYear();
    const startOfYear = new Date(Date.UTC(year, 0, 1));
    const endOfYear = new Date(Date.UTC(year + 1, 0, 1));

    const monthlyCounts = await User.aggregate([
      {
        $match: {
          createdAt: { $gte: startOfYear, $lt: endOfYear },
          role: { $in: ['member', 'student'] },
        },
      },
      {
        $group: {
          _id: { $month: '$createdAt' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const priorCount = await User.countDocuments({
      createdAt: { $lt: startOfYear },
      role: { $in: ['member', 'student'] },
    });

    const countByMonth = new Map(monthlyCounts.map((item) => [item._id, item.count]));
    let cumulative = priorCount;

    const growth = MONTH_NAMES.map((month, idx) => {
      cumulative += countByMonth.get(idx + 1) || 0;
      return { month, members: cumulative };
    });

    res.json({ success: true, data: growth });
  } catch (error) {
    next(error);
  }
};

exports.getEventStats = async (req, res, next) => {
  try {
    const stats = await Registration.aggregate([
      { $match: { status: { $ne: 'rejected' } } },
      {
        $group: {
          _id: '$eventId',
          registrations: { $sum: 1 },
          attended: { $sum: { $cond: ['$checkedIn', 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'events',
          localField: '_id',
          foreignField: '_id',
          as: 'event',
        },
      },
      { $unwind: '$event' },
      {
        $project: {
          _id: 0,
          eventId: '$_id',
          name: '$event.name',
          registrations: 1,
          attended: 1,
        },
      },
      { $sort: { registrations: -1 } },
      { $limit: 10 },
    ]);

    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

exports.getRevenueStats = async (req, res, next) => {
  try {
    const year = parseInt(req.query.year, 10) || new Date().getFullYear();
    const startOfYear = new Date(Date.UTC(year, 0, 1));
    const endOfYear = new Date(Date.UTC(year + 1, 0, 1));

    const monthlyRevenue = await Event.aggregate([
      { $match: { date: { $gte: startOfYear, $lt: endOfYear } } },
      {
        $group: {
          _id: { $month: '$date' },
          revenue: { $sum: '$revenue' },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const revByMonth = new Map(monthlyRevenue.map((item) => [item._id, item.revenue]));
    const stats = MONTH_NAMES.map((name, idx) => ({
      name,
      revenue: revByMonth.get(idx + 1) || 0,
    }));

    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};
