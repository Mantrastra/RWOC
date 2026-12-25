'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../lib/api';
import { eventsApi } from '../lib/events';

const EventContext = createContext(null);

export const useEvent = () => {
  const context = useContext(EventContext);
  if (!context) {
    throw new Error('useEvent must be used within an EventProvider');
  }
  return context;
};

export const EventProvider = ({ children }) => {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fetchRequestRef = useRef(0);

  // Get the event slug for API calls
  const eventSlug = selectedEvent?.slug;

  // Load saved event selection from localStorage
  useEffect(() => {
    const savedEventSlug = localStorage.getItem('currentEventSlug');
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
    const requestId = ++fetchRequestRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await eventsApi.getAll();
      if (requestId !== fetchRequestRef.current) return;
      // Handle different response formats
      let eventList = response.data?.data ?? response.data?.events ?? response.data ?? [];
      if (!eventList || !Array.isArray(eventList)) {
        eventList = [];
      }
      setEvents(eventList);

      // If no event is selected and we have events, select the first one
      if (!selectedEvent && eventList.length > 0) {
        const savedSlug = localStorage.getItem('currentEventSlug');
        const eventToSelect = savedSlug
          ? eventList.find((e) => e.slug === savedSlug) || eventList[0]
          : eventList[0];
        setSelectedEvent(eventToSelect);
      }
    } catch (err) {
      if (requestId !== fetchRequestRef.current) return;
      console.error('Failed to fetch events:', err);
      setError(getErrorMessage(err));
    } finally {
      if (requestId === fetchRequestRef.current) {
        setLoading(false);
      }
    }
  }, [selectedEvent]);

  // Fetch events on mount
  useEffect(() => {
    fetchEvents();
    return () => {
      fetchRequestRef.current += 1;
    };
  }, []);

  // Select an event
  const selectEvent = useCallback((eventOrSlug) => {
    let event;

    if (typeof eventOrSlug === 'string') {
      event = events.find(
        (e) => e.slug === eventOrSlug || e._id === eventOrSlug
      );
    } else {
      event = eventOrSlug;
    }

    if (event) {
      setSelectedEvent(event);
      localStorage.setItem('currentEventSlug', event.slug);
    }
  }, [events]);

  // Refresh events list
  const refreshEvents = useCallback(() => {
    return fetchEvents();
  }, [fetchEvents]);

  // Get event by slug
  const getEventBySlug = useCallback(async (slug) => {
    try {
      const response = await eventsApi.getBySlug(slug);
      return response.data?.data || response.data;
    } catch (err) {
      console.error('Failed to fetch event:', err);
      throw err;
    }
  }, []);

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
    getEventBySlug,
  };

  return (
    <EventContext.Provider value={value}>
      {children}
    </EventContext.Provider>
  );
};

export default EventContext;
