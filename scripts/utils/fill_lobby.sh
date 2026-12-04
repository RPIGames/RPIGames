#!/bin/bash
# Adds X new users to a lobby given in the first parameter. X is the second parameter to this function.

for (( i=0; i<$2; i++ ));
do
  ./utils/join_lobby.sh "$( ./utils/make_user.sh )" "$1"
done
