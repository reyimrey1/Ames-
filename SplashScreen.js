import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from "react-native";
import { Audio } from "expo-av";

export default function SplashScreen({ onFinish }) {
  // Animation du logo
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Lecture du son au démarrage
  useEffect(() => {
    let sound;

    (async () => {
      try {
        sound = new Audio.Sound();
        // 🔊 remplace "splash.mp3" par le nom de TON fichier si besoin
        await sound.loadAsync(require("./assets/splash.mp3"));
        await sound.playAsync();
      } catch (e) {
        console.log("Erreur son splash :", e);
      }
    })();

    return () => {
      if (sound) {
        sound.unloadAsync();
      }
    };
  }, []);

  const handleStart = () => {
    onFinish && onFinish();
  };

  return (
    <View style={styles.container}>
      <Animated.View
        style={{
          alignItems: "center",
          opacity: logoOpacity,
          transform: [{ scale: logoScale }],
        }}
      >
        {/* Logo */}
        <Image
          source={require("./assets/icon.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        {/* Signature */}
        <Text style={styles.signature}>
          Analyse des Matchs en EPS{"\n"}
          Élaboré par Pr. Imrani Radouane{"\n"}
          Professeur d’Éducation Physique et Sportive
        </Text>
      </Animated.View>

      {/* Bouton Commencer (OBLIGATOIRE pour continuer) */}
      <TouchableOpacity onPress={handleStart} style={styles.btn}>
        <Text style={styles.btnText}>Commencer</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f172a",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  logo: {
    width: 200,
    height: 200,
    marginBottom: 24,
  },
  signature: {
    fontSize: 18,
    color: "#ffffff",
    textAlign: "center",
    lineHeight: 26,
    marginBottom: 40,
    fontWeight: "500",
  },
  btn: {
    backgroundColor: "#e5e7eb",
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  btnText: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "700",
  },
});
