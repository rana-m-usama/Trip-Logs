from rest_framework import serializers


class PlanTripSerializer(serializers.Serializer):
    current_location = serializers.CharField(max_length=255)
    pickup_location = serializers.CharField(max_length=255)
    dropoff_location = serializers.CharField(max_length=255)
    current_cycle_used_hours = serializers.FloatField(min_value=0, max_value=70)
    start_datetime = serializers.DateTimeField(required=False, allow_null=True)
    average_speed_mph = serializers.FloatField(required=False, default=55.0, min_value=20, max_value=80)

    def validate(self, attrs):
        if attrs["current_location"].strip() == attrs["pickup_location"].strip():
            # Same start and pickup is fine — but warn if all three identical.
            pass
        return attrs
