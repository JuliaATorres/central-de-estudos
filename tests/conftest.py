"""Pytest configuration - sets up test environment before any imports."""
import os
import sys

# Set test environment BEFORE any imports that use config
os.environ["ENVIRONMENT"] = "testing"
os.environ["CENTRAL_API_TOKEN"] = "test-token-32-characters-long-enough-for-testing"
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

# Ensure the project root is in the path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))