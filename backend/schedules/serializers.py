from rest_framework import serializers


class ScheduleSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    name = serializers.CharField()
    parent_id = serializers.CharField(allow_null=True, required=False)
    created_by = serializers.CharField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    status = serializers.CharField(read_only=True)
    description = serializers.CharField(required=False, default="")


class FlightSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    schedule_id = serializers.CharField()
    airline_designator = serializers.CharField()
    flight_number = serializers.CharField()
    service_type = serializers.CharField(required=False, default="J")
    departure_date = serializers.DateField()
    departure_time = serializers.CharField()
    arrival_time = serializers.CharField()
    departure_station = serializers.CharField()
    arrival_station = serializers.CharField()
    aircraft_type = serializers.CharField(required=False, default="")
    is_ground_event = serializers.BooleanField(required=False, default=False)
    ground_event_type = serializers.CharField(required=False, default="")
    rotation_id = serializers.CharField(allow_null=True, required=False)
    tail_number = serializers.CharField(allow_null=True, required=False)
    modified_by = serializers.CharField(read_only=True)
    unique_id = serializers.CharField(read_only=True)
