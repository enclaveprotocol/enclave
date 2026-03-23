/**
 * Analytics utility for Vercel Analytics
 * Provides a centralized tracking function for custom events
 */
import { track as vercelTrack } from "@vercel/analytics/react";

/**
 * Track a custom event with optional properties
 * @param name - Event name in snake_case (e.g., 'post_vote', 'comment_create')
 * @param properties - Optional event properties in camelCase
 */
export function track(name: string, properties?: Record<string, string | number | boolean | null | undefined>) {
  vercelTrack(name, properties);
}
