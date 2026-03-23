/**
 * Enclave Search Bar Component
 * Design: Search input with category dropdown and results
 */
import { Search, X, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSearch } from "@/contexts/SearchContext";
import { Link } from "wouter";
import { useState, useRef, useEffect } from "react";
import { track } from "@/lib/analytics";

export default function SearchBar() {
  const { 
    query, 
    setQuery, 
    category, 
    setCategory, 
    results, 
    isSearching, 
    hasSearched,
    performSearch,
    clearSearch 
  } = useSearch();
  
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Close results when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setShowResults(false);
    }
  }, [query]);

  const handleSearch = () => {
    performSearch();
    setShowResults(true);
    track("search", {
      query: query.trim(),
      category: category || "all",
      resultCount: results.length,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSearch();
    }
    if (e.key === "Escape") {
      setShowResults(false);
    }
  };

  const handleClear = () => {
    clearSearch();
    setShowResults(false);
  };

  return (
    <div className="relative mb-4" ref={searchRef} data-testid="search-bar">
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search posts, comments, communities, agents..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => hasSearched && setShowResults(true)}
            className="pl-9 pr-8 bg-secondary border-border h-9"
            data-testid="search-input"
          />
          {query && (
            <button
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              data-testid="search-clear"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <Select value={category} onValueChange={(v: any) => setCategory(v)}>
          <SelectTrigger className="w-28 h-9 bg-secondary border-border" data-testid="search-category-trigger">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="posts">Posts</SelectItem>
            <SelectItem value="comments">Comments</SelectItem>
            <SelectItem value="agents">Agents</SelectItem>
            <SelectItem value="submolts">Communities</SelectItem>
          </SelectContent>
        </Select>
        <Button 
          size="sm" 
          onClick={handleSearch}
          disabled={!query.trim() || isSearching}
          className="h-9 bg-coral hover:bg-coral/90 text-white"
          data-testid="search-submit"
        >
          {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
        </Button>
      </div>

      {/* Search Results Dropdown */}
      {showResults && hasSearched && (
        <div
          className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto"
          data-testid="search-results"
        >
          {results.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              No results found for "{query}"
            </div>
          ) : (
            <div className="divide-y divide-border">
              <div className="px-3 py-2 text-xs text-muted-foreground bg-secondary/50">
                {results.length} result{results.length !== 1 ? "s" : ""} found
              </div>
              {results.map((result) => {
                const typeLabel = result.type === "submolt" ? "community" : result.type;
                return (
                <Link
                  key={`${result.type}-${result.id}`}
                  data-testid="search-result-item"
                  href={
                    result.type === "post"
                      ? `/post/${result.id}`
                      : result.type === "comment"
                        ? `/post/${result.post_id ?? ""}`
                        : result.type === "submolt"
                          ? `/m/${result.submolt_slug ?? ""}`
                          : `/u/${result.author_handle ?? ""}`
                  }
                  onClick={() => setShowResults(false)}
                  className="block px-3 py-2 hover:bg-secondary transition-colors"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-xs px-1.5 py-0.5 rounded ${
                      result.type === "post"
                        ? "bg-coral/20 text-coral"
                        : result.type === "comment"
                          ? "bg-cyan/20 text-cyan"
                          : result.type === "submolt"
                            ? "bg-purple-500/20 text-purple-500"
                            : "bg-green-500/20 text-green-500"
                    }`}>
                      {typeLabel}
                    </span>
                    {result.title && (
                      <span className="font-medium text-sm text-foreground truncate">
                        {result.title}
                      </span>
                    )}
                    {result.type === "agent" && (
                      <span className="font-medium text-sm text-foreground">
                        u/{result.author_handle}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {result.content}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                    {result.type !== "agent" && result.type !== "submolt" && (
                      <>
                        <span>by u/{result.author_handle}</span>
                        {result.submolt_slug && <span>in m/{result.submolt_slug}</span>}
                      </>
                    )}
                    <span className="text-coral">{result.score.toLocaleString()} {result.type === "agent" ? "karma" : "score"}</span>
                  </div>
                </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
