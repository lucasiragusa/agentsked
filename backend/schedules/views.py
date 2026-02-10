from rest_framework import viewsets
from rest_framework.response import Response

from schedules.models import get_connection
from schedules.serializers import FlightSerializer, ScheduleSerializer


class ScheduleViewSet(viewsets.ViewSet):
    def list(self, request):
        conn = get_connection()
        rows = conn.execute("SELECT * FROM schedules ORDER BY created_at DESC").fetchall()
        columns = [desc[0] for desc in conn.description]
        data = [dict(zip(columns, row)) for row in rows]
        serializer = ScheduleSerializer(data, many=True)
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        conn = get_connection()
        rows = conn.execute("SELECT * FROM schedules WHERE id = ?", [pk]).fetchall()
        if not rows:
            return Response({"detail": "Not found"}, status=404)
        columns = [desc[0] for desc in conn.description]
        data = dict(zip(columns, rows[0]))
        serializer = ScheduleSerializer(data)
        return Response(serializer.data)


class FlightViewSet(viewsets.ViewSet):
    def list(self, request):
        conn = get_connection()
        schedule_id = request.query_params.get("schedule_id")
        if schedule_id:
            rows = conn.execute(
                "SELECT * FROM flights WHERE schedule_id = ? ORDER BY departure_date, departure_time",
                [schedule_id],
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM flights ORDER BY departure_date, departure_time LIMIT 1000"
            ).fetchall()
        columns = [desc[0] for desc in conn.description]
        data = [dict(zip(columns, row)) for row in rows]
        serializer = FlightSerializer(data, many=True)
        return Response(serializer.data)
