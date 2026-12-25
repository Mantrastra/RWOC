import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";
import { eventsApi } from "../api/events";
import { getErrorMessage } from "../api/index";
import { useAuth } from "./AuthContext";

const EventContext = createContext(null);

export const useEvent = () => {
  const context = useContext(EventContext);
  if (!context) {
    throw new Error("useEvent must be used within an EventProvider");
  }
  return context;
};

export const EventProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fetchRequestRef = useRef(0);

  // Get the event slug for API calls
  const eventSlug = selectedEvent?.slug;

  // Load saved event selection from localStorage
  useEffect(() => {
    const savedEventSlug = localStorage.getItem("selectedEvent");
    if (savedEventSlug && events.length > 0) {
      const event = events.find((e) => e.slug === savedEventSlug);
      if (event) {
        setSelectedEvent(event);
      } else if (events.length > 0) {
        // Saved event no longer exists, select first one
        setSelectedEvent(events[0]);
      }
    } else if (events.length > 0 && !selectedEvent) {
      // No saved selection, select first event
      setSelectedEvent(events[0]);
    }
  }, [events]);

  // Fetch all events
  const fetchEvents = useCallback(async () => {
    if (!isAuthenticated) return;

    const requestId = ++fetchRequestRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await eventsApi.getAll();
      if (requestId !== fetchRequestRef.current) return;
      console.log("Events API response:", response.data);
      // Ensure we always get an array - handle null data explicitly
      let eventList = response.data?.data ?? response.data?.events ?? [];
      if (!eventList || !Array.isArray(eventList)) {
        console.log("No events found or invalid format, using empty array");
        eventList = [];
      }
      setEvents(eventList);

      // If no event is selected and we have events, select the first one
      if (!selectedEvent && eventList.length > 0) {
        const savedSlug = localStorage.getItem("selectedEvent");
        const eventToSelect = savedSlug
          ? eventList.find((e) => e.slug === savedSlug) || eventList[0]
          : eventList[0];
        setSelectedEvent(eventToSelect);
      }
    } catch (err) {
      if (requestId !== fetchRequestRef.current) return;
      console.error("Failed to fetch events:", err);
      setError(getErrorMessage(err));
    } finally {
      if (requestId === fetchRequestRef.current) {
        setLoading(false);
      }
    }
  }, [isAuthenticated]);

  // Fetch events when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      fetchEvents();
    } else {
      fetchRequestRef.current += 1;
      setEvents([]);
      setSelectedEvent(null);
      setLoading(false);
      setError(null);
    }
  }, [isAuthenticated, fetchEvents]);

  // Select an event
  const selectEvent = useCallback(
    (eventOrSlug) => {
      let event;

      if (typeof eventOrSlug === "string") {
        event = events.find(
          (e) => e.slug === eventOrSlug || e._id === eventOrSlug,
        );
      } else {
        event = eventOrSlug;
      }

      if (event) {
        setSelectedEvent(event);
        localStorage.setItem("selectedEvent", event.slug);
      }
    },
    [events],
  );

  // Refresh events list
  const refreshEvents = useCallback(() => {
    return fetchEvents();
  }, [fetchEvents]);

  // Create a new event
  const createEvent = async (data) => {
    try {
      const response = await eventsApi.create(data);
      const newEvent = response.data.data || response.data;
      fetchRequestRef.current += 1;
      setEvents((prev) => [newEvent, ...prev]);
      return { success: true, data: newEvent };
    } catch (err) {
      return { success: false, error: getErrorMessage(err) };
    }
  };

  // Update an event
  const updateEvent = async (id, data) => {
    try {
      await eventsApi.update(id, data);
      await fetchEvents(); // Refresh to get updated data
      return { success: true };
    } catch (err) {
      return { success: false, error: getErrorMessage(err) };
    }
  };

  // Delete an event
  const deleteEvent = async (id) => {
    try {
      await eventsApi.delete(id);
      fetchRequestRef.current += 1;
      setEvents((prev) => prev.filter((e) => e._id !== id));
      // If deleted event was selected, select another
      if (selectedEvent?._id === id) {
        const remaining = events.filter((e) => e._id !== id);
        setSelectedEvent(remaining[0] || null);
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: getErrorMessage(err) };
    }
  };

  const value = {
    // State
    events,
    selectedEvent,
    eventSlug,
    loading,
    error,

    // Actions
    selectEvent,
    refreshEvents,
    createEvent,
    updateEvent,
    deleteEvent,
  };

  return (
    <EventContext.Provider value={value}>{children}</EventContext.Provider>
  );
};

export default EventContext;
