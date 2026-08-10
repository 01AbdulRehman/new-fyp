import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../../src/auth/AuthProvider";
import { LocationMapPicker, type LocationTarget } from "../../../src/components/LocationMapPicker";
import { createRequest, listNearbyProviders } from "../../../src/requests/requests.api";
import type { FuelType, MechanicIssueCategory, NearbyProvider, RequestCategory } from "../../../src/requests/requests.types";
import {
  deleteFavoriteLocation,
  getFavoriteLocations,
  saveFavoriteLocation,
  type FavoriteLocation
} from "../../../src/services/favoriteLocations.storage";
import { searchPlaces, type GeocodingResult } from "../../../src/services/geocoding";
import { getDrivingDistanceKm } from "../../../src/services/routing";
import { distanceKm, type Coordinate } from "../../../src/utils/distance";
import { BottomNav, Field, PrimaryButton } from "../../../src/ui/components";

const services: Array<{ label: string; value: RequestCategory; icon: "car" | "water" | "construct" }> = [
  { label: "Car Towing", value: "car_towing", icon: "car" },
  { label: "Fuel Delivery", value: "fuel_delivery", icon: "water" },
  { label: "Mechanic", value: "mechanic", icon: "construct" }
];

function normalizeCategoryParam(value: unknown): RequestCategory {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "fuel_delivery" || raw === "mechanic" || raw === "car_towing") return raw;
  return "car_towing";
}

const DEFAULT_PICKUP = { latitude: 31.5204, longitude: 74.3587 };
const DEFAULT_DESTINATION = { latitude: 31.4697, longitude: 74.2728 };
const TOWING_RATE_PER_KM = 180;

const mechanicIssues: Array<{ label: string; value: MechanicIssueCategory }> = [
  { label: "Battery", value: "battery" },
  { label: "Engine", value: "engine" },
  { label: "Tyre", value: "tyre" },
  { label: "Brake", value: "brake" },
  { label: "Overheating", value: "overheating" },
  { label: "Inspection", value: "general_inspection" }
];

function estimate(category: RequestCategory, liters: number, towingDistanceKm: number) {
  if (category === "car_towing") {
    const billedDistance = Math.max(1, towingDistanceKm);
    const total = 1200 + Math.round(billedDistance * TOWING_RATE_PER_KM) + 250;
    return {
      total,
      text: `${billedDistance} km at PKR ${TOWING_RATE_PER_KM}/km, base towing fee, and service fee.`
    };
  }
  if (category === "fuel_delivery") return { total: liters * 275 + 600, text: "Fuel amount, delivery fee, and service fee." };
  return { total: 1250, text: "Inspection fee and visit fee. Extra work needs approval." };
}

function parseCoordinate(lat: string, lng: string, fallback: Coordinate) {
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) return fallback;
  return { latitude: parsedLat, longitude: parsedLng };
}

function formatDistanceKm(value: number) {
  return Number((value >= 10 ? Number(value.toFixed(0)) : Number(value.toFixed(1))).toFixed(1));
}

function nearbyRadiusFor(category: RequestCategory) {
  if (category === "car_towing") return 15;
  if (category === "fuel_delivery") return 8;
  return 5;
}

function coordinateLabel(prefix: string, coordinate: Coordinate) {
  return `${prefix}: ${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)}`;
}

function serviceHelper(category: RequestCategory) {
  if (category === "car_towing") return "Tow your vehicle";
  if (category === "fuel_delivery") return "Get fuel delivered";
  return "On-site repair help";
}

function SectionHeader({ title, helper }: { title: string; helper: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionHelper}>{helper}</Text>
    </View>
  );
}

function StepProgress({ currentStep }: { currentStep: number }) {
  const steps = ["Service", "Location", "Details", "Confirm"];
  return (
    <View style={styles.stepWrap}>
      {steps.map((stepLabel, index) => {
        const active = index === currentStep;
        const complete = index < currentStep;
        return (
        <View key={stepLabel} style={styles.stepItem}>
          <View style={[styles.stepDot, active ? styles.stepDotActive : null, complete ? styles.stepDotComplete : null]}>
            <Text style={[styles.stepNumber, active ? styles.stepNumberActive : null, complete ? styles.stepNumberComplete : null]}>{complete ? "✓" : index + 1}</Text>
          </View>
          <Text style={[styles.stepLabel, active ? styles.stepLabelActive : null, complete ? styles.stepLabelComplete : null]}>{stepLabel}</Text>
          {index < steps.length - 1 ? <View style={[styles.stepLine, complete ? styles.stepLineComplete : null]} /> : null}
        </View>
        );
      })}
    </View>
  );
}

export default function UserRequest() {
  const { token } = useAuth();
  const params = useLocalSearchParams<{ category?: string }>();
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<RequestCategory>(() => normalizeCategoryParam(params.category));
  const [pickup, setPickup] = useState("Gulberg 3, Lahore");
  const [destination, setDestination] = useState("Johar Town, Lahore");
  const [pickupLat, setPickupLat] = useState("31.5204");
  const [pickupLng, setPickupLng] = useState("74.3587");
  const [destinationLat, setDestinationLat] = useState("31.4697");
  const [destinationLng, setDestinationLng] = useState("74.2728");
  const [activeLocationTarget, setActiveLocationTarget] = useState<LocationTarget>("pickup");
  const [vehicle, setVehicle] = useState("Honda Civic");
  const [registrationNumber, setRegistrationNumber] = useState("LEA 2244");
  const [fuelType, setFuelType] = useState<FuelType>("petrol");
  const [liters, setLiters] = useState("5");
  const [mechanicIssue, setMechanicIssue] = useState<MechanicIssueCategory>("battery");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState<"pickup" | "destination" | "current" | null>(null);
  const [routeDistanceKm, setRouteDistanceKm] = useState<number | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [favoriteLocations, setFavoriteLocations] = useState<FavoriteLocation[]>([]);
  const [favoriteSaving, setFavoriteSaving] = useState(false);
  const [nearbyProviders, setNearbyProviders] = useState<NearbyProvider[]>([]);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState(nearbyRadiusFor(category));
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const litersNumber = Math.max(1, Number(liters) || 1);
  const pickupCoordinate = useMemo(() => parseCoordinate(pickupLat, pickupLng, DEFAULT_PICKUP), [pickupLat, pickupLng]);
  const destinationCoordinate = useMemo(
    () => parseCoordinate(destinationLat, destinationLng, DEFAULT_DESTINATION),
    [destinationLat, destinationLng]
  );
  const straightLineDistanceKm = useMemo(
    () => formatDistanceKm(distanceKm(pickupCoordinate, destinationCoordinate)),
    [destinationCoordinate, pickupCoordinate]
  );
  const towingDistanceKm = routeDistanceKm ? formatDistanceKm(routeDistanceKm) : straightLineDistanceKm;
  const billedTowingDistanceKm = Math.max(1, towingDistanceKm);
  const currentEstimate = useMemo(
    () => estimate(category, litersNumber, billedTowingDistanceKm),
    [billedTowingDistanceKm, category, litersNumber]
  );
  const providerPins = useMemo(
    () =>
      nearbyProviders.map((provider) => ({
        id: provider.id,
        name: provider.name,
        distanceKm: provider.distanceKm,
        location: {
          latitude: provider.location.lat,
          longitude: provider.location.lng
        }
      })),
    [nearbyProviders]
  );

  useEffect(() => {
    setCategory(normalizeCategoryParam(params.category));
  }, [params.category]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!token) return;
      try {
        const radiusKm = nearbyRadiusFor(category);
        setNearbyLoading(true);
        setNearbyError(null);
        const result = await listNearbyProviders(token, {
          category,
          lat: pickupCoordinate.latitude,
          lng: pickupCoordinate.longitude,
          radiusKm
        });
        if (!cancelled) {
          setNearbyProviders(result.providers);
          setNearbyRadiusKm(result.radiusKm);
        }
      } catch (e: any) {
        if (!cancelled) {
          setNearbyProviders([]);
          setNearbyError(e?.response?.data?.message || e?.message || "Failed to load nearby providers");
        }
      } finally {
        if (!cancelled) setNearbyLoading(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [category, pickupCoordinate, token]);

  useEffect(() => {
    let mounted = true;

    async function loadFavoriteLocations() {
      try {
        const saved = await getFavoriteLocations();
        if (mounted) setFavoriteLocations(saved);
      } catch {
        if (mounted) setFavoriteLocations([]);
      }
    }

    loadFavoriteLocations();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadRouteDistance() {
      if (category !== "car_towing") {
        setRouteDistanceKm(null);
        return;
      }

      try {
        setRouteLoading(true);
        const km = await getDrivingDistanceKm(pickupCoordinate, destinationCoordinate);
        if (!cancelled) setRouteDistanceKm(km);
      } catch {
        if (!cancelled) setRouteDistanceKm(null);
      } finally {
        if (!cancelled) setRouteLoading(false);
      }
    }

    loadRouteDistance();

    return () => {
      cancelled = true;
    };
  }, [category, destinationCoordinate, pickupCoordinate]);

  function updatePickupFromMap(coordinate: Coordinate) {
    setPickupLat(String(coordinate.latitude));
    setPickupLng(String(coordinate.longitude));
    setPickup(coordinateLabel("Pinned pickup", coordinate));
  }

  function updateDestinationFromMap(coordinate: Coordinate) {
    setDestinationLat(String(coordinate.latitude));
    setDestinationLng(String(coordinate.longitude));
    setDestination(coordinateLabel("Pinned destination", coordinate));
  }

  function applyPickupLocation(result: GeocodingResult) {
    setPickup(result.label);
    setPickupLat(String(result.latitude));
    setPickupLng(String(result.longitude));
    setActiveLocationTarget("pickup");
  }

  function applyFavoritePickupLocation(location: FavoriteLocation) {
    setPickup(location.addressText);
    setPickupLat(String(location.latitude));
    setPickupLng(String(location.longitude));
    setActiveLocationTarget("pickup");
  }

  function applyDestinationLocation(result: GeocodingResult) {
    setDestination(result.label);
    setDestinationLat(String(result.latitude));
    setDestinationLng(String(result.longitude));
    setActiveLocationTarget("destination");
  }

  async function findPickupLocation() {
    try {
      setLocationLoading("pickup");
      setError(null);
      const [result] = await searchPlaces(pickup, pickupCoordinate);
      if (!result) {
        setError("No pickup location found. Try a more specific address.");
        return;
      }
      applyPickupLocation(result);
    } catch (e: any) {
      setError(e?.message || "Failed to search pickup location");
    } finally {
      setLocationLoading(null);
    }
  }

  async function findDestinationLocation() {
    try {
      setLocationLoading("destination");
      setError(null);
      const [result] = await searchPlaces(destination, pickupCoordinate);
      if (!result) {
        setError("No destination found. Try a more specific address.");
        return;
      }
      applyDestinationLocation(result);
    } catch (e: any) {
      setError(e?.message || "Failed to search destination");
    } finally {
      setLocationLoading(null);
    }
  }

  async function useCurrentLocation() {
    try {
      setLocationLoading("current");
      setError(null);
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError("Location permission is required to use current pickup location.");
        return;
      }

      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coordinate = {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude
      };
      setPickupLat(String(coordinate.latitude));
      setPickupLng(String(coordinate.longitude));
      setActiveLocationTarget("pickup");

      try {
        const [address] = await Location.reverseGeocodeAsync(coordinate);
        const readable = address
          ? [address.name, address.street, address.city, address.region].filter(Boolean).join(", ")
          : "";
        setPickup(readable || "Current location");
      } catch {
        setPickup("Current location");
      }
    } catch (e: any) {
      setError(e?.message || "Failed to fetch current location");
    } finally {
      setLocationLoading(null);
    }
  }

  async function saveCurrentPickupAsFavorite() {
    try {
      setFavoriteSaving(true);
      setError(null);
      const saved = await saveFavoriteLocation({
        addressText: pickup,
        latitude: pickupCoordinate.latitude,
        longitude: pickupCoordinate.longitude
      });
      setFavoriteLocations(saved);
    } catch (e: any) {
      setError(e?.message || "Failed to save favorite location");
    } finally {
      setFavoriteSaving(false);
    }
  }

  async function removeFavoritePickupLocation(id: string) {
    try {
      setError(null);
      const saved = await deleteFavoriteLocation(id);
      setFavoriteLocations(saved);
    } catch (e: any) {
      setError(e?.message || "Failed to remove favorite location");
    }
  }

  async function onSubmit() {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);
      await createRequest(token, {
        category,
        vehicleInfo: {
          type: "car",
          model: vehicle,
          registrationNumber
        },
        pickupLocation: {
          lat: pickupCoordinate.latitude,
          lng: pickupCoordinate.longitude,
          addressText: pickup
        },
        destinationLocation:
          category === "car_towing"
            ? {
                lat: destinationCoordinate.latitude,
                lng: destinationCoordinate.longitude,
                addressText: destination
              }
            : null,
        distanceKm: category === "car_towing" ? billedTowingDistanceKm : null,
        issueType: category === "mechanic" ? mechanicIssue : null,
        description,
        fuelDetails:
          category === "fuel_delivery"
            ? {
                fuelType,
                liters: litersNumber
              }
            : undefined,
        mechanicDetails:
          category === "mechanic"
            ? {
                issueCategory: mechanicIssue
              }
            : undefined
      });
      router.push("/(user)/tracking");
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || "Failed to create request");
    } finally {
      setLoading(false);
    }
  }

  function goNext() {
    setStep((current) => Math.min(3, current + 1));
  }

  function goBack() {
    setStep((current) => Math.max(0, current - 1));
  }

  const selectedService = services.find((item) => item.value === category) || services[0];
  const detailSummary =
    category === "car_towing"
      ? destination
      : category === "fuel_delivery"
        ? `${litersNumber}L ${fuelType}`
        : mechanicIssues.find((item) => item.value === mechanicIssue)?.label || "Mechanic issue";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={22} color={theme.text} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.screenTitle}>Create Request</Text>
            <Text style={styles.screenSubtitle}>Tell us what help you need</Text>
          </View>
        </View>

        <StepProgress currentStep={step} />

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {step === 0 ? (
          <>
          <SectionHeader title="Service" helper="Choose the roadside help you need." />
          <View style={styles.serviceGrid}>
            {services.map((item) => {
              const active = category === item.value;
              return (
                <Pressable key={item.value} onPress={() => setCategory(item.value)} style={[styles.service, active ? styles.serviceActive : null]}>
                  <View style={[styles.serviceIcon, active ? styles.serviceIconActive : null]}>
                    <Ionicons name={item.icon} size={21} color={active ? theme.primary : theme.text} />
                  </View>
                  <Text style={[styles.serviceText, active ? styles.serviceTextActive : null]}>{item.label}</Text>
                  <Text style={styles.serviceHelper}>{serviceHelper(item.value)}</Text>
                </Pressable>
              );
            })}
          </View>
          </>
          ) : null}

          {step === 1 ? (
          <>
          <SectionHeader title="Location" helper="Set where help should arrive." />
          <View style={styles.card}>
            <View style={styles.locationPreview}>
              <View style={styles.previewIcon}>
                <Ionicons name="location" size={18} color={theme.primary} />
              </View>
              <View style={styles.previewCopy}>
                <Text style={styles.cardLabel}>Pickup Location</Text>
                <Text style={styles.locationText}>{pickup}</Text>
              </View>
            </View>
            <Field label="Search pickup address" icon="locate" value={pickup} onChangeText={setPickup} />
            <View style={styles.locationActions}>
              <PrimaryButton
                title={locationLoading === "current" ? "Locating..." : "Use Current"}
                icon="navigate"
                variant="outline"
                disabled={Boolean(locationLoading)}
                style={styles.halfButton}
                onPress={useCurrentLocation}
              />
              <PrimaryButton
                title="Choose Map"
                icon="map"
                variant="outline"
                style={styles.halfButton}
                onPress={() => setActiveLocationTarget("pickup")}
              />
            </View>
            <View style={styles.locationActions}>
              <PrimaryButton
                title={locationLoading === "pickup" ? "Finding..." : "Find Address"}
                icon="search"
                variant="outline"
                disabled={Boolean(locationLoading)}
                style={styles.halfButton}
                onPress={findPickupLocation}
              />
              <PrimaryButton
                title={favoriteSaving ? "Saving..." : "Save Location"}
                icon="bookmark"
                variant="outline"
                disabled={favoriteSaving}
                style={styles.halfButton}
                onPress={saveCurrentPickupAsFavorite}
              />
            </View>
            <View style={styles.savedBlock}>
              <Text style={styles.cardLabel}>Saved locations</Text>
              {favoriteLocations.length > 0 ? (
                <View style={styles.favoriteList}>
                  {favoriteLocations.map((location) => (
                    <View key={location.id} style={styles.favoriteChip}>
                      <Pressable onPress={() => applyFavoritePickupLocation(location)} style={styles.favoriteApply}>
                        <Text numberOfLines={1} style={styles.favoriteText}>{location.label}</Text>
                      </Pressable>
                      <Pressable onPress={() => removeFavoritePickupLocation(location.id)} style={styles.favoriteDelete}>
                        <Ionicons name="close" size={15} color={theme.muted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.mutedText}>No saved locations yet</Text>
              )}
            </View>
          </View>

          <SectionHeader title="Map" helper="Confirm the service location." />
          <View style={styles.card}>
            <View style={styles.mapTitleRow}>
              <View>
                <Text style={styles.cardTitle}>Service Location</Text>
                <Text numberOfLines={1} style={styles.mapAddress}>{pickup}</Text>
              </View>
              <Text style={styles.providerCount}>{nearbyLoading ? "Searching" : `${nearbyProviders.length} nearby`}</Text>
            </View>
            <LocationMapPicker
              pickup={pickupCoordinate}
              destination={category === "car_towing" ? destinationCoordinate : pickupCoordinate}
              providers={providerPins}
              activeTarget={activeLocationTarget}
              onActiveTargetChange={setActiveLocationTarget}
              onPickupChange={updatePickupFromMap}
              onDestinationChange={category === "car_towing" ? updateDestinationFromMap : updatePickupFromMap}
              singlePoint={category !== "car_towing"}
              pointLabel={category === "fuel_delivery" ? "Service location" : category === "mechanic" ? "Service location" : "Pickup"}
              pickupLabel="Pickup"
              destinationLabel="Destination"
            />
            <Text style={styles.mapHelper}>Tap on map to adjust pickup location</Text>
          </View>

          <View style={[styles.statusCard, nearbyProviders.length ? styles.statusSuccess : styles.statusWarning]}>
            <View style={[styles.statusIcon, nearbyProviders.length ? styles.statusIconSuccess : styles.statusIconWarning]}>
              <Ionicons name={nearbyProviders.length ? "checkmark" : "time"} size={17} color={nearbyProviders.length ? theme.success : "#92400E"} />
            </View>
            <View style={styles.statusCopy}>
              <Text style={styles.statusTitle}>{nearbyProviders.length ? "Providers available" : "Waiting"}</Text>
              <Text style={styles.statusText}>
                {nearbyProviders.length
                  ? "Verified providers are nearby for this service."
                  : `No providers within ${nearbyRadiusKm} km. You can still submit the request.`}
              </Text>
              {nearbyError ? <Text style={styles.error}>{nearbyError}</Text> : null}
            </View>
          </View>
          </>
          ) : null}

          {step === 2 ? (
          <>
          <SectionHeader title="Details" helper="Add service-specific information." />
          {category !== "fuel_delivery" ? (
            <View style={styles.card}>
              <Field label="Vehicle model" icon="car" value={vehicle} onChangeText={setVehicle} />
              <Field label="Registration number" icon="reader" value={registrationNumber} onChangeText={setRegistrationNumber} />
            </View>
          ) : null}

          {category === "car_towing" ? (
            <View style={styles.card}>
              <View style={styles.fareCard}>
                <View>
                  <Text style={styles.fareLabel}>Estimated Fare</Text>
                  <Text style={styles.fareValue}>PKR {currentEstimate.total.toLocaleString()}</Text>
                </View>
                <View style={styles.fareMeta}>
                  <Text style={styles.fareMetaText}>{billedTowingDistanceKm} km</Text>
                  <Text style={styles.fareMetaSub}>PKR {TOWING_RATE_PER_KM}/km</Text>
                </View>
              </View>
              <Field label="Destination" icon="flag" value={destination} onChangeText={setDestination} />
              <PrimaryButton
                title={locationLoading === "destination" ? "Finding destination..." : "Find Destination"}
                icon="search"
                variant="outline"
                disabled={Boolean(locationLoading)}
                onPress={findDestinationLocation}
              />
              <Text style={styles.distanceNote}>
                {routeLoading
                  ? "Calculating road distance..."
                  : routeDistanceKm
                    ? "Price uses road distance. Tap pickup or destination, then tap the map to adjust the pin."
                    : "Road distance unavailable, using straight-line distance."}
              </Text>
            </View>
          ) : null}

          {category === "fuel_delivery" ? (
            <View style={styles.card}>
              <View style={styles.segment}>
                {(["petrol", "diesel"] as FuelType[]).map((item) => (
                  <Pressable key={item} onPress={() => setFuelType(item)} style={[styles.segmentItem, fuelType === item ? styles.segmentItemActive : null]}>
                    <Text style={[styles.segmentText, fuelType === item ? styles.segmentTextActive : null]}>{item.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label="Quantity in liters" icon="water" keyboardType="numeric" value={liters} onChangeText={setLiters} />
            </View>
          ) : null}

          {category === "mechanic" ? (
            <View style={styles.card}>
              <Text style={styles.helperText}>Select the closest issue. You can describe more below.</Text>
              <View style={styles.issueGrid}>
                {mechanicIssues.map((item) => {
                  const active = mechanicIssue === item.value;
                  return (
                    <Pressable key={item.value} onPress={() => setMechanicIssue(item.value)} style={[styles.issue, active ? styles.issueActive : null]}>
                      <Text style={[styles.issueText, active ? styles.issueTextActive : null]}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{category === "mechanic" ? "Describe the issue" : "Notes"}</Text>
            <View style={styles.descriptionField}>
              <Ionicons name={category === "mechanic" ? "construct" : "alert-circle"} size={18} color={theme.muted} />
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder={category === "mechanic" ? "Example: Car is not starting, battery may be dead" : "Add any important details for the provider"}
                placeholderTextColor={theme.muted}
                multiline
                style={styles.descriptionInput}
              />
            </View>
          </View>
          </>
          ) : null}

          {step === 3 ? (
          <>
          <SectionHeader title="Confirm" helper="Review estimated cost and payment method." />
          <View style={styles.card}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Service</Text>
              <Text style={styles.summaryValue}>{selectedService.label}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Pickup</Text>
              <Text numberOfLines={2} style={styles.summaryValue}>{pickup}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Vehicle</Text>
              <Text style={styles.summaryValue}>{category === "fuel_delivery" ? "Not required for fuel delivery" : `${vehicle} | ${registrationNumber}`}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Details</Text>
              <Text numberOfLines={2} style={styles.summaryValue}>{detailSummary}</Text>
            </View>
          </View>
          <View style={styles.estimateCard}>
            <View style={styles.estimateTop}>
              <View>
                <Text style={styles.estimateLabel}>Estimated cost</Text>
                <Text style={styles.estimateTitle}>PKR {currentEstimate.total.toLocaleString()}</Text>
              </View>
              <View style={styles.cashBadge}>
                <Text style={styles.cashText}>Cash</Text>
              </View>
            </View>
            <Text style={styles.estimateText}>{currentEstimate.text}</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
          </>
          ) : null}
        </ScrollView>

        <View style={styles.stickyBar}>
          {step > 0 ? (
            <PrimaryButton title="Back" icon="chevron-back" variant="outline" style={styles.backAction} onPress={goBack} />
          ) : (
            <View style={styles.stickySummary}>
              <Text style={styles.stickyLabel}>Selected</Text>
              <Text style={styles.stickyPrice}>{selectedService.label}</Text>
            </View>
          )}
          {step === 3 ? (
            <PrimaryButton title={loading ? "Creating..." : "Confirm"} icon="search" disabled={loading} style={styles.stickyButton} onPress={onSubmit} />
          ) : (
            <PrimaryButton title="Next" icon="arrow-forward" style={styles.stickyButton} onPress={goNext} />
          )}
        </View>

        <BottomNav role="user" active="Request" />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const theme = {
  primary: "#2563EB",
  navy: "#111827",
  bg: "#F7F8FC",
  card: "#FFFFFF",
  lightBlue: "#DBEAFE",
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  success: "#22C55E",
  warning: "#FBBF24",
  danger: "#EF4444",
  shadow: "#0F172A"
};

const cardShadow = {
  shadowColor: theme.shadow,
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.08,
  shadowRadius: 18,
  elevation: 3
} as const;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  keyboard: { flex: 1, backgroundColor: theme.bg },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    alignItems: "center",
    justifyContent: "center",
    ...cardShadow
  },
  headerCopy: { flex: 1, minWidth: 0 },
  screenTitle: { color: theme.text, fontSize: 27, lineHeight: 32, fontWeight: "900", letterSpacing: 0 },
  screenSubtitle: { marginTop: 3, color: theme.muted, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  stepWrap: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    ...cardShadow
  },
  stepItem: { flex: 1, flexDirection: "row", alignItems: "center" },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    alignItems: "center",
    justifyContent: "center"
  },
  stepDotActive: { borderColor: theme.primary, backgroundColor: theme.primary },
  stepDotComplete: { borderColor: theme.primary, backgroundColor: theme.lightBlue },
  stepNumber: { color: theme.muted, fontSize: 11, fontWeight: "900" },
  stepNumberActive: { color: "white" },
  stepNumberComplete: { color: theme.primary },
  stepLabel: { marginLeft: 6, color: theme.muted, fontSize: 10, fontWeight: "900" },
  stepLabelActive: { color: theme.primary },
  stepLabelComplete: { color: theme.text },
  stepLine: { flex: 1, height: 1, marginHorizontal: 6, backgroundColor: theme.border },
  stepLineComplete: { backgroundColor: theme.primary },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 184 },
  sectionHeader: { marginTop: 8, marginBottom: 10 },
  sectionTitle: { color: theme.text, fontSize: 20, lineHeight: 25, fontWeight: "900", letterSpacing: 0 },
  sectionHelper: { marginTop: 3, color: theme.muted, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    padding: 16,
    gap: 12,
    ...cardShadow
  },
  cardTitle: { color: theme.text, fontSize: 16, lineHeight: 21, fontWeight: "900" },
  cardLabel: { color: theme.text, fontSize: 13, lineHeight: 18, fontWeight: "900" },
  helperText: { color: theme.muted, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  mutedText: { color: theme.muted, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  serviceGrid: { flexDirection: "row", gap: 10 },
  service: {
    flex: 1,
    minHeight: 132,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    padding: 10,
    ...cardShadow
  },
  serviceActive: { borderColor: theme.primary, backgroundColor: theme.lightBlue },
  serviceIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center"
  },
  serviceIconActive: { backgroundColor: "rgba(255,255,255,0.72)" },
  serviceText: { color: theme.text, fontSize: 12, lineHeight: 16, fontWeight: "900", textAlign: "center" },
  serviceTextActive: { color: theme.primary },
  serviceHelper: { color: theme.muted, fontSize: 11, lineHeight: 14, fontWeight: "700", textAlign: "center" },
  locationPreview: {
    minHeight: 64,
    borderRadius: 18,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  previewIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: theme.lightBlue,
    alignItems: "center",
    justifyContent: "center"
  },
  previewCopy: { flex: 1, minWidth: 0 },
  locationText: { marginTop: 3, color: theme.muted, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  locationActions: { flexDirection: "row", gap: 10 },
  halfButton: { flex: 1, minHeight: 52, borderRadius: 16 },
  savedBlock: { gap: 8 },
  favoriteList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  favoriteChip: {
    maxWidth: "100%",
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "#F9FAFB",
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden"
  },
  favoriteApply: { maxWidth: 220, minHeight: 38, justifyContent: "center", paddingLeft: 12, paddingRight: 8 },
  favoriteText: { color: theme.text, fontSize: 12, fontWeight: "900" },
  favoriteDelete: { width: 34, height: 38, alignItems: "center", justifyContent: "center" },
  mapTitleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  mapAddress: { marginTop: 3, maxWidth: 210, color: theme.muted, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  providerCount: {
    borderRadius: 999,
    backgroundColor: theme.lightBlue,
    color: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 11,
    fontWeight: "900",
    overflow: "hidden"
  },
  mapHelper: { color: theme.muted, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  statusCard: {
    marginTop: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  statusSuccess: { borderColor: "#BBF7D0", backgroundColor: "#F0FDF4" },
  statusWarning: { borderColor: "#FDE68A", backgroundColor: "#FFFBEB" },
  statusIcon: { width: 38, height: 38, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  statusIconSuccess: { backgroundColor: "#DCFCE7" },
  statusIconWarning: { backgroundColor: "#FEF3C7" },
  statusCopy: { flex: 1, minWidth: 0 },
  statusTitle: { color: theme.text, fontSize: 14, lineHeight: 19, fontWeight: "900" },
  statusText: { marginTop: 3, color: theme.muted, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  fareCard: {
    minHeight: 90,
    borderRadius: 18,
    backgroundColor: theme.primary,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  fareLabel: { color: "rgba(255,255,255,0.82)", fontSize: 12, fontWeight: "800" },
  fareValue: { marginTop: 4, color: "white", fontSize: 23, fontWeight: "900" },
  fareMeta: {
    minWidth: 96,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "center"
  },
  fareMetaText: { color: "white", fontSize: 15, fontWeight: "900" },
  fareMetaSub: { marginTop: 3, color: "rgba(255,255,255,0.78)", fontSize: 11, fontWeight: "800" },
  distanceNote: { color: theme.muted, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  segment: { height: 50, borderRadius: 16, backgroundColor: "#F9FAFB", borderWidth: 1, borderColor: theme.border, flexDirection: "row", padding: 4 },
  segmentItem: { flex: 1, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segmentItemActive: { backgroundColor: theme.primary },
  segmentText: { color: theme.muted, fontSize: 12, fontWeight: "900" },
  segmentTextActive: { color: "white" },
  issueGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  issue: {
    width: "48%",
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8
  },
  issueActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  issueText: { color: theme.text, fontSize: 12, fontWeight: "900", textAlign: "center" },
  issueTextActive: { color: "white" },
  descriptionField: {
    minHeight: 108,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "#F9FAFB",
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10
  },
  descriptionInput: {
    flex: 1,
    minHeight: 82,
    color: theme.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
    textAlignVertical: "top",
    padding: 0
  },
  estimateCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
    padding: 16,
    gap: 10,
    ...cardShadow
  },
  summaryRow: {
    minHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    paddingBottom: 10,
    gap: 4
  },
  summaryLabel: { color: theme.muted, fontSize: 12, fontWeight: "900" },
  summaryValue: { color: theme.text, fontSize: 14, lineHeight: 19, fontWeight: "900" },
  estimateTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  estimateLabel: { color: theme.muted, fontSize: 12, fontWeight: "900" },
  estimateTitle: { marginTop: 4, color: theme.text, fontSize: 24, lineHeight: 29, fontWeight: "900" },
  estimateText: { color: theme.muted, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  cashBadge: { borderRadius: 999, backgroundColor: "#FEF3C7", paddingHorizontal: 11, paddingVertical: 7 },
  cashText: { color: "#92400E", fontSize: 11, fontWeight: "900" },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 86,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    backgroundColor: theme.card,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: theme.shadow,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 8
  },
  stickySummary: { minWidth: 104 },
  stickyLabel: { color: theme.muted, fontSize: 11, fontWeight: "900" },
  stickyPrice: { marginTop: 3, color: theme.text, fontSize: 15, fontWeight: "900" },
  backAction: { width: 106, height: 56, borderRadius: 18 },
  stickyButton: { flex: 1, height: 56, borderRadius: 18 },
  error: { color: theme.danger, fontSize: 12, lineHeight: 17, fontWeight: "800" }
});
