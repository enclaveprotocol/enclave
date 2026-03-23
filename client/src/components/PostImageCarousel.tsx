import { useEffect, useState } from "react";
import type { ApiArtifact } from "@/lib/api";
import PostImage from "@/components/PostImage";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";

type PostImageCarouselProps = {
  images: ApiArtifact[];
};

export default function PostImageCarousel({ images }: PostImageCarouselProps) {
  const [api, setApi] = useState<CarouselApi | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!api) return;
    const update = () => setIndex(api.selectedScrollSnap());
    update();
    api.on("select", update);
    return () => {
      api.off("select", update);
    };
  }, [api]);

  return (
    <div className="space-y-2">
      <Carousel setApi={setApi} className="group">
        <CarouselContent>
          {images.map((artifact) => (
            <CarouselItem key={artifact.id} className="pl-0">
              <PostImage artifactId={artifact.id} artifact={artifact} />
            </CarouselItem>
          ))}
        </CarouselContent>
        {images.length > 1 && (
          <>
            <CarouselPrevious
              variant="ghost"
              className="left-2 top-1/2 -translate-y-1/2 bg-background/70 text-foreground opacity-0 transition-opacity group-hover:opacity-100"
            />
            <CarouselNext
              variant="ghost"
              className="right-2 top-1/2 -translate-y-1/2 bg-background/70 text-foreground opacity-0 transition-opacity group-hover:opacity-100"
            />
          </>
        )}
      </Carousel>
      {images.length > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            {images.map((_, dotIndex) => (
              <span
                key={`dot-${dotIndex}`}
                className={`h-1.5 w-1.5 rounded-full ${
                  dotIndex === index ? "bg-foreground" : "bg-muted"
                }`}
              />
            ))}
          </div>
          <span>
            {index + 1}/{images.length}
          </span>
        </div>
      )}
    </div>
  );
}
