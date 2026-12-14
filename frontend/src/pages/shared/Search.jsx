import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { HiOutlineCalendar } from 'react-icons/hi2';
import { useAuth } from '../../context/AuthContext';
import { getAllEvents } from '../../api/event.service';
import { searchUsers } from '../../api/user.service';
import Card from '../../components/ui/Card';
import Avatar from '../../components/ui/Avatar';
import Spinner from '../../components/ui/Spinner';

const Search = () => {
  const [searchParams] = useSearchParams();
  const query = (searchParams.get('q') || '').trim();
  const { can } = useAuth();

  const [results, setResults] = useState({ events: [], members: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!query) return;

    let active = true;
    const eventsPromise = getAllEvents();
    const usersPromise = can?.viewAdminPanel ? searchUsers(query) : Promise.resolve({ data: { data: [] } });

    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true);
          setError('');
        }
        return Promise.all([eventsPromise, usersPromise]);
      })
      .then(([eventsRes, usersRes]) => {
        if (!active) return;
        const allEvents = eventsRes.data.data || [];
        const qLower = query.toLowerCase();
        const matchedEvents = allEvents.filter(
          (e) =>
            e.name?.toLowerCase().includes(qLower) ||
            e.category?.toLowerCase().includes(qLower) ||
            e.venue?.toLowerCase().includes(qLower)
        );

        setResults({
          events: matchedEvents,
          members: usersRes.data.data || [],
        });
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Search failed. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, can?.viewAdminPanel]);

  const displayedResults = query ? results : { events: [], members: [] };

  return (
    <div className="space-y-8 select-none max-w-4xl">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Search Results</h1>
        <p className="text-sm text-slate-500">
          {query ? `Query matches for "${query}" across the database` : 'Enter a search query in the top bar'}
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-sm font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : displayedResults.events.length === 0 && displayedResults.members.length === 0 ? (
        <div className="text-center py-20 glass rounded-2xl border border-slate-200/10">
          <p className="text-slate-500 font-medium">No matches found for your search query.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {displayedResults.events.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-bold text-slate-800 dark:text-white text-lg">Matched Events</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {displayedResults.events.map((evt) => (
                  <Link key={evt._id} to={`/dashboard/events/${evt._id}`} className="block">
                    <Card className="flex items-center gap-4 hover:shadow-lg hover:border-primary/20 transition-all border border-slate-200/10">
                      <div className="p-3 bg-primary/10 text-primary text-xl rounded-xl">
                        <HiOutlineCalendar />
                      </div>
                      <div className="text-left">
                        <h4 className="font-bold text-sm text-slate-800 dark:text-white">{evt.name}</h4>
                        <p className="text-xs text-slate-500 capitalize">
                          {evt.category} • {new Date(evt.date).toLocaleDateString()}
                        </p>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {displayedResults.members.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-bold text-slate-800 dark:text-white text-lg">Matched Members</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {displayedResults.members.map((mem) => (
                  <Card key={mem._id} className="flex items-center gap-4 border border-slate-200/10">
                    <Avatar name={mem.name} src={mem.photo} size="sm" />
                    <div className="text-left">
                      <h4 className="font-bold text-sm text-slate-800 dark:text-white">{mem.name}</h4>
                      <p className="text-xs text-slate-500 uppercase">
                        {mem.rollNo} • {mem.department}
                      </p>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Search;
