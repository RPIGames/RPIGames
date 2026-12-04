#!/bin/bash
# Adds X new users to a lobby given in the first parameter. X is the second parameter to this function.

for (( i=0; i<$2; i++ ));
do
  ./scripts/utils/join_lobby.sh "$( ./scripts/utils/make_user.sh )" "$1"
done
