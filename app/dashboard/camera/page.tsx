"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Camera,
  Video,
  VideoOff,
  Maximize2,
  Settings,
  Circle,
  RefreshCw,
} from "lucide-react";

export default function CameraPage() {
  const [isStreaming, setIsStreaming] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 🔥 GANTI IP INI SESUAI SERVER PYTHON KAMU
  const STREAM_URL = "http://localhost:5000/video";

  const toggleStream = () => {
    setIsStreaming(!isStreaming);
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">
            YOLO Object Detection
          </h2>
          <p className="text-sm text-muted-foreground">
            Live camera feed with real-time object detection
          </p>
        </div>

        <Badge
          variant={isStreaming ? "default" : "secondary"}
          className={isStreaming ? "bg-success text-success-foreground" : ""}
        >
          <Circle
            className={`h-2 w-2 mr-1 ${
              isStreaming ? "fill-current animate-pulse" : ""
            }`}
          />
          {isStreaming ? "Live" : "Offline"}
        </Badge>
      </div>

      {/* CAMERA STREAM */}
      <Card className="bg-card border-border overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div>
            <CardTitle className="text-card-foreground flex items-center gap-2">
              <Camera className="h-5 w-5 text-primary" />
              Camera Feed
            </CardTitle>
            <CardDescription>
              YOLOv8 real-time detection (kuncup / tidak kuncup)
            </CardDescription>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={toggleFullscreen}>
              <Maximize2 className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon">
              <Settings className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div
            className={`relative ${
              isFullscreen ? "h-[80vh]" : "aspect-video"
            } bg-black`}
          >
            {isStreaming ? (
              <>
                {/* ✅ STREAM DARI FLASK */}
                <img
                  src={STREAM_URL}
                  alt="YOLO Stream"
                  className="w-full h-full object-cover"
                />

                {/* Overlay */}
                <div className="absolute top-4 left-4 flex gap-2">
                  <Badge className="bg-destructive text-white">
                    <Circle className="h-2 w-2 mr-1 fill-current animate-pulse" />
                    REC
                  </Badge>
                  <Badge variant="outline" className="bg-white/80 text-black">
                    YOLOv8 - Live
                  </Badge>
                </div>

                <div className="absolute bottom-4 left-4 right-4">
                  <div className="flex justify-between">
                    <Badge variant="outline" className="bg-white/80 text-black">
                      Detection: ACTIVE
                    </Badge>
                    <Badge variant="outline" className="bg-white/80 text-black">
                      Model: bunga.pt
                    </Badge>
                  </div>
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center space-y-4">
                  <VideoOff className="h-12 w-12 text-muted-foreground mx-auto" />
                  <p className="text-muted-foreground">
                    Camera stream is offline
                  </p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* CONTROL */}
      <div className="flex gap-4">
        <Button
          onClick={toggleStream}
          variant={isStreaming ? "destructive" : "default"}
        >
          {isStreaming ? (
            <>
              <VideoOff className="h-4 w-4 mr-2" />
              Stop Stream
            </>
          ) : (
            <>
              <Video className="h-4 w-4 mr-2" />
              Start Stream
            </>
          )}
        </Button>

        <Button variant="outline" onClick={() => window.location.reload()}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>
    </div>
  );
}
