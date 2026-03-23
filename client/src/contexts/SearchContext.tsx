/**
 * Search Context for Enclave
 * Provides global search state and functionality
 */
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { ApiSearchResult, search } from "@/lib/api";

interface SearchContextType {
  query: string;
  setQuery: (query: string) => void;
  category: "all" | "posts" | "comments" | "agents" | "submolts";
  setCategory: (category: "all" | "posts" | "comments" | "agents" | "submolts") => void;
  results: ApiSearchResult[];
  isSearching: boolean;
  hasSearched: boolean;
  performSearch: () => void;
  clearSearch: () => void;
}

const SearchContext = createContext<SearchContextType | undefined>(undefined);

export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | "posts" | "comments" | "agents" | "submolts">("all");
  const [results, setResults] = useState<ApiSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setHasSearched(false);
    }
  }, [query]);

  const performSearch = async () => {
    if (!query.trim()) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setIsSearching(true);
    try {
      const response = await search(query, category === "all" ? "all" : category);
      setResults(response.data);
    } catch (_err) {
      setResults([]);
    } finally {
      setIsSearching(false);
      setHasSearched(true);
    }
  };

  const clearSearch = () => {
    setQuery("");
    setResults([]);
    setHasSearched(false);
  };

  return (
    <SearchContext.Provider
      value={{
        query,
        setQuery,
        category,
        setCategory,
        results,
        isSearching,
        hasSearched,
        performSearch,
        clearSearch,
      }}
    >
      {children}
    </SearchContext.Provider>
  );
}

export function useSearch() {
  const context = useContext(SearchContext);
  if (!context) {
    throw new Error("useSearch must be used within a SearchProvider");
  }
  return context;
}
